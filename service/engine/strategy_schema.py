"""Versioned strategy definition (JSON), validation and plain-English description.

The JSON is never executed as code: strategy_compiler.py translates only the
operators listed here into vectorised pandas operations.
"""
from typing import Optional
from pydantic import BaseModel, Field

from .indicators import CATALOG

SCHEMA_VERSION = "1.0"

COMPARE_OPS = {"gt": ">", "ge": ">=", "lt": "<", "le": "<=", "eq": "=="}
CROSS_OPS = {"crosses_above": "crosses above", "crosses_below": "crosses below"}
PCT_OPS = {"pct_change_gte": "rises by at least", "pct_change_lte": "changes by at most"}
TREND_OPS = {"rising_for": "has risen for", "falling_for": "has fallen for"}   # right = number of consecutive bars
ALL_OPS = set(COMPARE_OPS) | set(CROSS_OPS) | set(PCT_OPS) | set(TREND_OPS)

SIZING_METHODS = {"percent_equity", "percent_cash", "fixed_units", "fixed_cash", "risk_per_trade"}
MAX_PERIOD, MAX_DEPTH, MAX_CONDITIONS = 1000, 4, 50
ZERO_OK_PARAMS = {"trend_bars", "trend_pct", "min_range_pct", "gap_pct"}   # 0 switches the filter off


class Operand(BaseModel):
    ind: Optional[str] = None            # indicator or price field name from the catalogue
    params: dict = Field(default_factory=dict)
    value: Optional[float] = None        # literal number


class Reference(BaseModel):
    # bars_ago: compare with the same series N bars earlier (1 = previous bar)
    # rolling_high / rolling_low: highest / lowest of the previous `period` completed bars
    # entry_price: the actual simulated fill price of the open trade
    type: str = "bars_ago"
    bars: int = 1
    period: int = 20


class Condition(BaseModel):
    id: Optional[str] = None
    left: Operand
    operator: str
    right: Optional[Operand] = None
    reference: Optional[Reference] = None
    timeframe: Optional[str] = None


class Group(BaseModel):
    logic: str = "AND"                   # AND | OR | NOT (NOT negates the AND of its children)
    conditions: list = Field(default_factory=list)   # Condition or Group dicts


class PositionSizing(BaseModel):
    method: str = "percent_equity"
    value: float = 95.0                  # % for percent_*, units for fixed_units, INR for fixed_cash, % risk for risk_per_trade


class Risk(BaseModel):
    stop_loss_pct: Optional[float] = None
    take_profit_pct: Optional[float] = None
    max_holding_bars: Optional[int] = None
    trailing_stop_pct: Optional[float] = None   # stop follows the best price since entry, never loosens
    cooldown_bars: Optional[int] = None         # wait this many bars after a trade closes before a new entry


class Costs(BaseModel):
    commission_rate: float = 0.001       # per side, fraction of trade value (0.001 = 0.10%)
    slippage_rate: float = 0.0005        # per side, fraction of price


class Execution(BaseModel):
    signal_timing: str = "after_bar_close"
    fill_timing: str = "next_bar_open"


class StrategyDef(BaseModel):
    schema_version: str = SCHEMA_VERSION
    name: str = "Untitled strategy"
    description: str = ""
    preset: Optional[str] = None
    instrument: str = ""
    benchmark: Optional[str] = None
    timeframe: str = "1d"
    initial_capital: float = 100000.0
    currency: str = "INR"
    mode: str = "long_only"              # long_only | long_short
    leverage: float = 1.0                # 1 = no leverage
    min_cash_reserve_pct: float = 0.0
    lot_size: int = 1
    allow_fractional: bool = False
    position_sizing: PositionSizing = Field(default_factory=PositionSizing)
    entry_rules: Group = Field(default_factory=Group)
    exit_rules: Group = Field(default_factory=Group)
    short_entry_rules: Optional[Group] = None
    short_exit_rules: Optional[Group] = None
    risk: Risk = Field(default_factory=Risk)
    costs: Costs = Field(default_factory=Costs)
    execution: Execution = Field(default_factory=Execution)
    # Policies that the engine actually implements. Anything else is rejected.
    repeated_signals: str = "ignore"
    pyramiding: str = "disabled"
    simultaneous_entry_exit: str = "exit_wins"
    reversal: str = "flat_first"


def _is_group(node):
    return isinstance(node, dict) and "conditions" in node


def walk_conditions(group, depth=1):
    """Yield (condition_dict, depth) for every leaf condition in a group dict."""
    for node in group.get("conditions", []):
        if _is_group(node):
            yield from walk_conditions(node, depth + 1)
        else:
            yield node, depth


def group_depth(group):
    depths = [group_depth(n) for n in group.get("conditions", []) if _is_group(n)]
    return 1 + (max(depths) if depths else 0)


def _check_operand(op, where, errors, allow_value=True):
    if not isinstance(op, dict):
        errors.append(f"{where}: operand is missing.")
        return
    has_ind, has_val = op.get("ind") is not None, op.get("value") is not None
    if has_ind == has_val:
        errors.append(f"{where}: operand needs exactly one of 'ind' (indicator/price field) or 'value'.")
        return
    if has_val and not allow_value:
        errors.append(f"{where}: a literal value is not allowed here.")
    if has_ind:
        name = op["ind"]
        if name not in CATALOG:
            errors.append(f"{where}: unknown indicator '{name}'. See /api/indicators/catalog.")
            return
        for k, v in (op.get("params") or {}).items():
            if k not in CATALOG[name]["params"]:
                errors.append(f"{where}: indicator '{name}' has no parameter '{k}'.")
            elif not isinstance(v, (int, float)) or v < 0 or (v == 0 and k not in ZERO_OK_PARAMS) or v > MAX_PERIOD:
                errors.append(f"{where}: parameter '{k}' must be a positive number up to {MAX_PERIOD}" + (" (0 is allowed to switch it off)." if k in ZERO_OK_PARAMS else "."))


def _check_condition(c, label, is_entry, errors):
    op = c.get("operator")
    if op not in ALL_OPS:
        errors.append(f"{label}: unknown operator '{op}'. Allowed: {sorted(ALL_OPS)}.")
        return
    _check_operand(c.get("left"), f"{label} left", errors)
    if c.get("timeframe") not in (None, "", "1d") and c.get("timeframe"):
        pass  # timeframe equality with the strategy timeframe is checked by the caller
    if op in TREND_OPS:
        n = (c.get("right") or {}).get("value")
        if n is None or (c.get("right") or {}).get("ind") is not None or int(n) != n or not (1 <= n <= 250):
            errors.append(f"{label}: '{op}' needs a whole number of bars between 1 and 250.")
        if c.get("reference"):
            errors.append(f"{label}: 'reference' only applies to percentage-change operators.")
    elif op in COMPARE_OPS or op in CROSS_OPS:
        _check_operand(c.get("right"), f"{label} right", errors)
        if c.get("reference"):
            errors.append(f"{label}: 'reference' only applies to percentage-change operators.")
    else:
        right = c.get("right") or {}
        if right.get("value") is None or right.get("ind") is not None:
            errors.append(f"{label}: percentage operators need right = {{'value': <percent>}}.")
        ref = c.get("reference")
        if not ref:
            errors.append(f"{label}: percentage change needs an explicit reference (bars_ago, rolling_high, rolling_low or entry_price). References are never implied.")
        else:
            rtype = ref.get("type")
            if rtype not in {"bars_ago", "rolling_high", "rolling_low", "entry_price"}:
                errors.append(f"{label}: unknown reference type '{rtype}'.")
            if rtype == "entry_price" and is_entry:
                errors.append(f"{label}: 'entry_price' cannot be used in entry rules because no position exists yet.")
            if rtype == "entry_price" and (c.get("left") or {}).get("ind") not in (None, "close", "open", "high", "low"):
                errors.append(f"{label}: entry_price comparisons need a price field on the left (close/open/high/low).")
            if rtype == "bars_ago" and not (1 <= int(ref.get("bars", 1)) <= MAX_PERIOD):
                errors.append(f"{label}: bars must be between 1 and {MAX_PERIOD}.")
            if rtype in ("rolling_high", "rolling_low") and not (1 <= int(ref.get("period", 20)) <= MAX_PERIOD):
                errors.append(f"{label}: period must be between 1 and {MAX_PERIOD}.")


def validate_strategy(raw: dict, benchmark_available: bool = True):
    """Return {valid, errors, warnings, strategy, description}. Never raises on bad user input."""
    errors, warnings = [], []
    try:
        strat = StrategyDef(**raw)
    except Exception as exc:  # pydantic validation error
        return {"valid": False, "errors": [f"Schema error: {exc}"], "warnings": [], "strategy": None, "description": ""}

    if strat.schema_version != SCHEMA_VERSION:
        errors.append(f"Unsupported schema_version '{strat.schema_version}' (this build supports {SCHEMA_VERSION}).")
    if strat.mode not in ("long_only", "long_short"):
        errors.append("mode must be 'long_only' or 'long_short'.")
    if strat.initial_capital <= 0:
        errors.append("initial_capital must be positive.")
    if strat.position_sizing.method not in SIZING_METHODS:
        errors.append(f"Unknown position sizing method. Allowed: {sorted(SIZING_METHODS)}.")
    else:
        m, val = strat.position_sizing.method, strat.position_sizing.value
        if m in ("percent_equity", "percent_cash") and not (0 < val <= 100):
            errors.append("Percent sizing must be between 0 and 100.")
        if m == "fixed_units" and (val < 1 or val != int(val)):
            errors.append("fixed_units must be a whole number >= 1 (whole shares only).")
        if m == "fixed_cash" and val <= 0:
            errors.append("fixed_cash must be positive.")
        if m == "risk_per_trade":
            if not (0 < val <= 100):
                errors.append("risk_per_trade is a percent of equity between 0 and 100.")
            if not strat.risk.stop_loss_pct:
                errors.append("risk_per_trade sizing needs a stop_loss_pct to measure risk distance.")
        if strat.lot_size > 1 and m in ("percent_equity", "percent_cash"):
            errors.append("lot_size > 1 is supported only with fixed_units, fixed_cash or risk_per_trade sizing.")
    if strat.allow_fractional:
        errors.append("Fractional shares are not supported by the backtesting.py engine; whole shares are used.")
    if strat.lot_size < 1:
        errors.append("lot_size must be >= 1.")
    if not (1.0 <= strat.leverage <= 10):
        errors.append("leverage must be between 1 (default, none) and 10.")
    elif strat.leverage > 1:
        warnings.append(f"Leverage {strat.leverage}x is enabled. Margin interest and margin calls are not modelled.")
    if not (0 <= strat.min_cash_reserve_pct < 100):
        errors.append("min_cash_reserve_pct must be in [0, 100).")
    for fld, allowed in (("repeated_signals", "ignore"), ("pyramiding", "disabled"),
                         ("simultaneous_entry_exit", "exit_wins"), ("reversal", "flat_first")):
        if getattr(strat, fld) != allowed:
            errors.append(f"Policy {fld}='{getattr(strat, fld)}' is not supported in this version (only '{allowed}').")
    if strat.execution.signal_timing != "after_bar_close" or strat.execution.fill_timing != "next_bar_open":
        errors.append("Only signal_timing='after_bar_close' with fill_timing='next_bar_open' is supported; same-bar fills would leak look-ahead information.")
    for lbl, val in (("commission_rate", strat.costs.commission_rate), ("slippage_rate", strat.costs.slippage_rate)):
        if not (0 <= val < 0.1):
            errors.append(f"{lbl} must be a fraction between 0 and 0.1 (e.g. 0.001 = 0.10%).")
    r = strat.risk
    if r.stop_loss_pct is not None and not (0 < r.stop_loss_pct < 100):
        errors.append("stop_loss_pct must be between 0 and 100.")
    if r.take_profit_pct is not None and r.take_profit_pct <= 0:
        errors.append("take_profit_pct must be positive.")
    if r.max_holding_bars is not None and r.max_holding_bars < 1:
        errors.append("max_holding_bars must be >= 1.")
    if r.trailing_stop_pct is not None and not (0 < r.trailing_stop_pct < 100):
        errors.append("trailing_stop_pct must be between 0 and 100.")
    if r.cooldown_bars is not None and r.cooldown_bars < 1:
        errors.append("cooldown_bars must be >= 1.")

    groups = {"entry_rules": (strat.entry_rules.model_dump(), True), "exit_rules": (strat.exit_rules.model_dump(), False)}
    if strat.short_entry_rules:
        groups["short_entry_rules"] = (strat.short_entry_rules.model_dump(), True)
    if strat.short_exit_rules:
        groups["short_exit_rules"] = (strat.short_exit_rules.model_dump(), False)

    n_cond = 0
    for gname, (g, is_entry) in groups.items():
        if g["logic"] not in ("AND", "OR", "NOT"):
            errors.append(f"{gname}: logic must be AND, OR or NOT.")
        if group_depth(g) > MAX_DEPTH:
            errors.append(f"{gname}: groups are nested deeper than {MAX_DEPTH} levels.")
        for i, (cond, _) in enumerate(walk_conditions(g), start=1):
            n_cond += 1
            label = f"{gname} condition #{i}"
            _check_condition(cond, label, is_entry, errors)
            tf = cond.get("timeframe")
            if tf and tf != strat.timeframe:
                errors.append(f"{label}: multi-timeframe rules are not supported (rule uses {tf}, strategy uses {strat.timeframe}).")
            for side in ("left", "right"):
                o = cond.get(side) or {}
                spec = CATALOG.get(o.get("ind"))
                if spec and spec.get("needs_benchmark") and not benchmark_available:
                    errors.append(f"{label}: '{o['ind']}' needs a benchmark instrument; select one in the data settings.")
    if n_cond > MAX_CONDITIONS:
        errors.append(f"At most {MAX_CONDITIONS} conditions are allowed.")

    if not strat.entry_rules.conditions:
        errors.append("entry_rules has no conditions: the strategy would never trade.")
    has_exit_cond = bool(strat.exit_rules.conditions)
    has_risk_exit = any([r.stop_loss_pct, r.take_profit_pct, r.max_holding_bars])
    if not has_exit_cond and not has_risk_exit:
        warnings.append("No exit rule, stop-loss, take-profit or holding limit: any position is held until the end of the test period.")
    if strat.mode == "long_short":
        if not strat.short_entry_rules or not strat.short_entry_rules.conditions:
            errors.append("long_short mode needs short_entry_rules.")
        if not (strat.short_exit_rules and strat.short_exit_rules.conditions) and not has_risk_exit:
            errors.append("long_short mode needs short_exit_rules or a stop-loss / take-profit / holding limit.")
        warnings.append("Short selling assumes borrow is available at no cost. Borrow fees and delivery-based shorting limits for Indian cash equities are not modelled.")
    if strat.costs.commission_rate == 0 and strat.costs.slippage_rate == 0:
        warnings.append("Zero costs and zero slippage: results will be optimistic.")

    return {
        "valid": not errors,
        "errors": errors,
        "warnings": warnings,
        "strategy": strat.model_dump() if not errors else None,
        "description": describe_strategy(strat) if not errors else "",
    }


# ---------- plain-English description ----------

def _operand_text(o):
    if o is None:
        return "?"
    if o.get("value") is not None:
        v = o["value"]
        return f"{v:g}"
    name, params = o["ind"], o.get("params") or {}
    spec = CATALOG[name]
    merged = {**spec["params"], **params}
    if name in ("close", "open", "high", "low"):
        return f"the {name}"
    if name.startswith("cdl_") and spec.get("pattern"):
        pretty = name[4:].replace("_", " ")
        changed = ", ".join(f"{k}={v:g}" for k, v in merged.items() if params.get(k) is not None and params[k] != spec["params"][k])
        return f"the {pretty} pattern" + (f" ({changed})" if changed else "")
    if "period" in merged and len(merged) == 1:
        return f"the {int(merged['period'])}-bar {name.upper()}"
    inner = ", ".join(f"{k}={v:g}" for k, v in merged.items())
    return f"{name.upper()}({inner})" if inner else name.upper()


def _condition_text(c):
    op = c["operator"]
    left = _operand_text(c["left"])
    lname = (c["left"] or {}).get("ind") or ""
    if lname.startswith("cdl_") and CATALOG.get(lname, {}).get("pattern") and op in ("eq", "ge", "gt") and (c["right"] or {}).get("value") in (1, 1.0, 0, 0.0):
        if op == "eq" and c["right"]["value"] == 0:
            return f"{left} has not just completed"
        return f"{left} has just completed (on this bar's close)"
    if op in COMPARE_OPS:
        words = {"gt": "is above", "ge": "is at or above", "lt": "is below", "le": "is at or below", "eq": "equals"}[op]
        return f"{left} {words} {_operand_text(c['right'])}"
    if op in CROSS_OPS:
        return f"{left} crosses {'above' if op == 'crosses_above' else 'below'} {_operand_text(c['right'])} (event, on the bar of the cross)"
    if op in TREND_OPS:
        n = int(c["right"]["value"])
        return f"{left} {TREND_OPS[op]} {n} bar{'s' if n != 1 else ''} in a row"
    pct = c["right"]["value"]
    ref = c["reference"]
    if ref["type"] == "bars_ago":
        base = "the previous bar" if ref.get("bars", 1) == 1 else f"{ref['bars']} bars earlier"
    elif ref["type"] == "entry_price":
        base = "the trade's entry price"
    else:
        kind = "highest high" if ref["type"] == "rolling_high" else "lowest low"
        base = f"the {kind} of the previous {ref.get('period', 20)} completed bars"
    if op == "pct_change_gte":
        return f"{left} is at least {pct:g}% above {base}" if pct >= 0 else f"{left} is no more than {abs(pct):g}% below {base}"
    return f"{left} is at least {abs(pct):g}% below {base}" if pct <= 0 else f"{left} is no more than {pct:g}% above {base}"


def _group_text(g, top=True):
    parts = []
    for node in g.get("conditions", []):
        parts.append(f"({_group_text(node, False)})" if _is_group(node) else _condition_text(node))
    if not parts:
        return "(no conditions)"
    logic = g.get("logic", "AND")
    if logic == "NOT":
        return "NOT (" + " AND ".join(parts) + ")"
    return f" {logic} ".join(parts)


def describe_strategy(strat: StrategyDef) -> str:
    d = strat.model_dump()
    lines = [f"Enter long when {_group_text(d['entry_rules'])}."]
    exits = []
    if d["exit_rules"]["conditions"]:
        exits.append(_group_text(d["exit_rules"]))
    r = strat.risk
    if r.stop_loss_pct:
        exits.append(f"the stop-loss of {r.stop_loss_pct:g}% below the entry is hit")
    if r.take_profit_pct:
        exits.append(f"the take-profit of {r.take_profit_pct:g}% above the entry is hit")
    if r.trailing_stop_pct:
        exits.append(f"the price falls {r.trailing_stop_pct:g}% from its best level since entry (trailing stop)")
    if r.max_holding_bars:
        exits.append(f"the position has been held for {r.max_holding_bars} bars")
    lines.append(("Exit long when " + " OR ".join(exits) + ".") if exits else "No exit rule: positions are held until the end of the test.")
    if strat.mode == "long_short" and d.get("short_entry_rules"):
        lines.append(f"Enter short when {_group_text(d['short_entry_rules'])}.")
        if d.get("short_exit_rules") and d["short_exit_rules"]["conditions"]:
            lines.append(f"Cover short when {_group_text(d['short_exit_rules'])}.")
    ps = strat.position_sizing
    size_txt = {"percent_equity": f"{ps.value:g}% of equity", "percent_cash": f"{ps.value:g}% of available cash",
                "fixed_units": f"{ps.value:g} shares", "fixed_cash": f"INR {ps.value:,.0f} per trade",
                "risk_per_trade": f"risking {ps.value:g}% of equity per trade"}.get(ps.method, ps.method)
    lines.append(f"Signals use completed bars; orders fill at the next bar's open. Position size: {size_txt}. "
                 f"Costs: {strat.costs.commission_rate * 100:.3f}% commission and {strat.costs.slippage_rate * 100:.3f}% slippage per side.")
    if r.cooldown_bars:
        lines.append(f"After a trade closes, no new entry is taken for {r.cooldown_bars} bar{'s' if r.cooldown_bars != 1 else ''}.")
    lines.append("If an exit and an entry signal occur together, the exit wins; repeated entry signals while in a position are ignored.")
    return " ".join(lines)
