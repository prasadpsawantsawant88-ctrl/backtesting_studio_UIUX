"""Translate a validated strategy definition into causal signal arrays.

Only whitelisted operators from strategy_schema.py are supported. Indicators are
calculated on the full history passed in (including pre-window warm-up bars) using
only past data, so a value at bar T never depends on bars after T.

A compiled rule group is a Node:
  - static: boolean numpy array (one value per bar), or
  - fn(i, state): used when the rule depends on the open trade (entry-price comparisons).
"""
from collections import namedtuple
import json
import numpy as np
import pandas as pd

from .indicators import CATALOG, compute_indicator
from .strategy_schema import COMPARE_OPS, CROSS_OPS, TREND_OPS, _is_group

Node = namedtuple("Node", ["static", "fn"])


class CompileError(ValueError):
    pass


class Compiler:
    def __init__(self, df, benchmark=None):
        self.df = df
        self.benchmark = benchmark
        self.n = len(df)
        self.cache = {}
        self.used = {}       # indicator key -> first valid bar index (warm-up length)
        self.has_volume = "Volume" in df.columns and df["Volume"].fillna(0).abs().sum() > 0

    # ----- operands -----
    def series(self, operand):
        if operand.get("value") is not None:
            return np.full(self.n, float(operand["value"]))
        name = operand["ind"]
        spec = CATALOG[name]
        if spec.get("needs_volume") and not self.has_volume:
            raise CompileError(f"Indicator '{name}' needs volume data, but this instrument has no usable volume.")
        params = {**spec["params"], **(operand.get("params") or {})}
        key = (name, json.dumps(params, sort_keys=True))
        if key not in self.cache:
            s = compute_indicator(self.df, name, params, self.benchmark).replace([np.inf, -np.inf], np.nan)
            self.cache[key] = s.to_numpy(dtype=float)
            first = s.first_valid_index()
            self.used[f"{name}{params}"] = int(self.df.index.get_loc(first)) if first is not None else self.n
        return self.cache[key]

    @staticmethod
    def _shift(a, k):
        out = np.full_like(a, np.nan)
        if k < len(a):
            out[k:] = a[:-k] if k > 0 else a
        return out

    # ----- conditions -----
    def condition(self, c):
        op = c["operator"]
        L = self.series(c["left"])
        with np.errstate(invalid="ignore", divide="ignore"):
            if op in COMPARE_OPS:
                R = self.series(c["right"])
                res = {"gt": L > R, "ge": L >= R, "lt": L < R, "le": L <= R,
                       "eq": np.isclose(L, R, equal_nan=False)}[op]
                return Node(res & ~np.isnan(L) & ~np.isnan(R), None)
            if op in CROSS_OPS:
                R = self.series(c["right"])
                Lp, Rp = self._shift(L, 1), self._shift(R, 1)
                if op == "crosses_above":
                    res = (L > R) & (Lp <= Rp)
                else:
                    res = (L < R) & (Lp >= Rp)
                valid = ~(np.isnan(L) | np.isnan(R) | np.isnan(Lp) | np.isnan(Rp))
                return Node(res & valid, None)
            if op in TREND_OPS:                      # N consecutive bars each higher (or lower) than the one before
                k = int(c["right"]["value"])
                step = (L > self._shift(L, 1)) if op == "rising_for" else (L < self._shift(L, 1))
                step = step & ~np.isnan(L) & ~np.isnan(self._shift(L, 1))
                run = np.ones(self.n, dtype=bool)
                for j in range(k):
                    run &= self._shift(step.astype(float), j) == 1.0
                return Node(run, None)
            # percentage change operators
            threshold = float(c["right"]["value"])
            ref = c["reference"]
            cmp = (lambda x: x >= threshold) if op == "pct_change_gte" else (lambda x: x <= threshold)
            if ref["type"] == "entry_price":
                def fn(i, st, L=L, cmp=cmp):
                    if st is None or np.isnan(L[i]):
                        return False
                    return bool(cmp((L[i] / st["entry_price"] - 1) * 100))
                return Node(None, fn)
            if ref["type"] == "bars_ago":
                base = self._shift(L, int(ref.get("bars", 1)))
            else:
                rname = "rolling_high" if ref["type"] == "rolling_high" else "rolling_low"
                base = self.series({"ind": rname, "params": {"period": int(ref.get("period", 20))}})
            change = (L / base - 1) * 100
            return Node(cmp(change) & ~np.isnan(change), None)

    # ----- groups -----
    def group(self, g):
        children = [self.group(n) if _is_group(n) else self.condition(n) for n in g["conditions"]]
        if not children:
            return Node(np.zeros(self.n, dtype=bool), None)
        logic = g.get("logic", "AND")
        combine_any = logic == "OR"
        if all(ch.static is not None for ch in children):
            arrs = [ch.static for ch in children]
            res = np.logical_or.reduce(arrs) if combine_any else np.logical_and.reduce(arrs)
            return Node(~res if logic == "NOT" else res, None)

        def fn(i, st, children=children, logic=logic):
            vals = (bool(ch.static[i]) if ch.static is not None else ch.fn(i, st) for ch in children)
            if logic == "OR":
                return any(vals)
            res = all(vals)
            return (not res) if logic == "NOT" else res
        return Node(None, fn)


def evaluate(node, i, state=None):
    if node is None:
        return False
    return bool(node.static[i]) if node.static is not None else bool(node.fn(i, state))


def compile_strategy(strategy: dict, df: pd.DataFrame, benchmark=None):
    """Return dict of Nodes + warm-up info for a validated strategy dict and a full-history OHLCV frame."""
    comp = Compiler(df, benchmark)
    out = {
        "entry_long": comp.group(strategy["entry_rules"]),
        "exit_long": comp.group(strategy["exit_rules"]) if strategy["exit_rules"]["conditions"] else None,
        "entry_short": None, "exit_short": None,
    }
    if strategy["mode"] == "long_short":
        out["entry_short"] = comp.group(strategy["short_entry_rules"])
        if strategy.get("short_exit_rules") and strategy["short_exit_rules"]["conditions"]:
            out["exit_short"] = comp.group(strategy["short_exit_rules"])
    out["warmup_bars"] = max(comp.used.values()) if comp.used else 0
    out["indicators_used"] = sorted(comp.used)
    return out
