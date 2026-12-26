"""Candlestick pattern detectors.

Every detector returns 1.0 on the bar where the pattern has JUST COMPLETED (its last candle is the current,
closed bar) and 0.0 otherwise, so a rule can act on the next bar's open with no look-ahead. Warm-up bars are NaN.
All thresholds are percentages and can be changed per rule:

  doji_pct      body at most this % of the bar's high-low range counts as a doji
  small_pct     body at most this % of the range counts as a small body
  long_pct      body at least this % of the range counts as a long body
  shadow_pct    the long shadow must be at least this % of the range
  tiny_pct      the opposite shadow must be at most this % of the range
  tol_pct       two prices within this % of each other count as equal
  gap_pct       required gap between candles, % of price (0 = just open beyond the prior close)
  min_range_pct ignore bars whose high-low range is below this % of close (filters noise)
  trend_bars    reversal patterns need a prior move over this many bars (0 = ignore the trend)
  trend_pct     ... of at least this % (down for bullish reversals, up for bearish ones)
"""
import numpy as np
import pandas as pd

CTX = {"trend_bars": 3, "trend_pct": 1.0}            # default trend context for reversal patterns
NOISE = {"min_range_pct": 0.0}


def _d(**kw):
    return kw


# name -> (bias, candles, description, default parameters)
PATTERNS = {
    # ---- one candle ----
    "doji": ("neutral", 1, "Doji: open and close almost equal (indecision)", _d(doji_pct=5.0, **NOISE)),
    "long_legged_doji": ("neutral", 1, "Long-legged doji: doji with long shadows on both sides", _d(doji_pct=5.0, shadow_pct=30.0, **NOISE)),
    "dragonfly_doji": ("bullish", 1, "Dragonfly doji: doji with a long lower shadow and almost no upper shadow", _d(doji_pct=5.0, shadow_pct=60.0, tiny_pct=10.0, **NOISE, **CTX)),
    "gravestone_doji": ("bearish", 1, "Gravestone doji: doji with a long upper shadow and almost no lower shadow", _d(doji_pct=5.0, shadow_pct=60.0, tiny_pct=10.0, **NOISE, **CTX)),
    "hammer": ("bullish", 1, "Hammer: small body at the top, long lower shadow, after a fall", _d(small_pct=30.0, shadow_pct=60.0, tiny_pct=10.0, **NOISE, **CTX)),
    "inverted_hammer": ("bullish", 1, "Inverted hammer: small body at the bottom, long upper shadow, after a fall", _d(small_pct=30.0, shadow_pct=60.0, tiny_pct=10.0, **NOISE, **CTX)),
    "hanging_man": ("bearish", 1, "Hanging man: hammer shape after a rise", _d(small_pct=30.0, shadow_pct=60.0, tiny_pct=10.0, **NOISE, **CTX)),
    "shooting_star": ("bearish", 1, "Shooting star: small body at the bottom, long upper shadow, after a rise", _d(small_pct=30.0, shadow_pct=60.0, tiny_pct=10.0, **NOISE, **CTX)),
    "bullish_marubozu": ("bullish", 1, "Bullish marubozu: strong up candle with almost no shadows", _d(long_pct=95.0, **NOISE)),
    "bearish_marubozu": ("bearish", 1, "Bearish marubozu: strong down candle with almost no shadows", _d(long_pct=95.0, **NOISE)),
    "long_bullish_candle": ("bullish", 1, "Long bullish candle: up candle with a body of at least long_pct of the range", _d(long_pct=70.0, **NOISE)),
    "long_bearish_candle": ("bearish", 1, "Long bearish candle: down candle with a body of at least long_pct of the range", _d(long_pct=70.0, **NOISE)),
    "bullish_candle_pct": ("bullish", 1, "Close is at least min_pct % above the open", _d(min_pct=1.0)),
    "bearish_candle_pct": ("bearish", 1, "Close is at least min_pct % below the open", _d(min_pct=1.0)),
    "spinning_top": ("neutral", 1, "Spinning top: small body with shadows on both sides", _d(small_pct=30.0, shadow_pct=25.0, **NOISE)),
    "bullish_belt_hold": ("bullish", 1, "Bullish belt hold: long up candle opening at its low, after a fall", _d(long_pct=60.0, tiny_pct=5.0, **NOISE, **CTX)),
    "bearish_belt_hold": ("bearish", 1, "Bearish belt hold: long down candle opening at its high, after a rise", _d(long_pct=60.0, tiny_pct=5.0, **NOISE, **CTX)),
    # ---- two candles ----
    "bullish_engulfing": ("bullish", 2, "Bullish engulfing: up candle whose body covers the previous down body, after a fall", _d(engulf_pct=100.0, **NOISE, **CTX)),
    "bearish_engulfing": ("bearish", 2, "Bearish engulfing: down candle whose body covers the previous up body, after a rise", _d(engulf_pct=100.0, **NOISE, **CTX)),
    "bullish_harami": ("bullish", 2, "Bullish harami: small up body inside the previous long down body", _d(long_pct=50.0, **NOISE, **CTX)),
    "bearish_harami": ("bearish", 2, "Bearish harami: small down body inside the previous long up body", _d(long_pct=50.0, **NOISE, **CTX)),
    "bullish_harami_cross": ("bullish", 2, "Bullish harami cross: doji inside the previous long down body", _d(long_pct=50.0, doji_pct=5.0, **NOISE, **CTX)),
    "bearish_harami_cross": ("bearish", 2, "Bearish harami cross: doji inside the previous long up body", _d(long_pct=50.0, doji_pct=5.0, **NOISE, **CTX)),
    "piercing_line": ("bullish", 2, "Piercing line: up candle opens below the prior close and closes above the middle of the prior down body", _d(long_pct=50.0, pierce_pct=50.0, gap_pct=0.0, **NOISE, **CTX)),
    "dark_cloud_cover": ("bearish", 2, "Dark cloud cover: down candle opens above the prior close and closes below the middle of the prior up body", _d(long_pct=50.0, pierce_pct=50.0, gap_pct=0.0, **NOISE, **CTX)),
    "tweezer_bottom": ("bullish", 2, "Tweezer bottom: down candle then up candle with the same low, after a fall", _d(tol_pct=0.1, **NOISE, **CTX)),
    "tweezer_top": ("bearish", 2, "Tweezer top: up candle then down candle with the same high, after a rise", _d(tol_pct=0.1, **NOISE, **CTX)),
    "bullish_kicker": ("bullish", 2, "Bullish kicker: down candle then an up candle opening at or above the prior open", _d(long_pct=50.0, **NOISE)),
    "bearish_kicker": ("bearish", 2, "Bearish kicker: up candle then a down candle opening at or below the prior open", _d(long_pct=50.0, **NOISE)),
    "bullish_counterattack": ("bullish", 2, "Bullish counterattack: long down candle then a long up candle gapping down and closing at the prior close", _d(long_pct=60.0, tol_pct=0.1, **NOISE, **CTX)),
    "bearish_counterattack": ("bearish", 2, "Bearish counterattack: long up candle then a long down candle gapping up and closing at the prior close", _d(long_pct=60.0, tol_pct=0.1, **NOISE, **CTX)),
    "matching_low": ("bullish", 2, "Matching low: two down candles closing at the same price, after a fall", _d(tol_pct=0.1, **NOISE, **CTX)),
    "matching_high": ("bearish", 2, "Matching high: two up candles closing at the same price, after a rise", _d(tol_pct=0.1, **NOISE, **CTX)),
    "homing_pigeon": ("bullish", 2, "Homing pigeon: two down candles, the second inside the body of the first", _d(**NOISE, **CTX)),
    "bullish_separating_lines": ("bullish", 2, "Bullish separating lines: down candle then an up candle opening at the same open (uptrend continuation)", _d(long_pct=50.0, tol_pct=0.1, trend_bars=3, trend_pct=1.0, **NOISE)),
    "bearish_separating_lines": ("bearish", 2, "Bearish separating lines: up candle then a down candle opening at the same open (downtrend continuation)", _d(long_pct=50.0, tol_pct=0.1, trend_bars=3, trend_pct=1.0, **NOISE)),
    "on_neck": ("bearish", 2, "On-neck: long down candle, then a small up candle closing at the prior low (downtrend continuation)", _d(long_pct=60.0, tol_pct=0.1, **NOISE)),
    "inside_bar": ("neutral", 2, "Inside bar: high and low both inside the previous bar's range", _d(**NOISE)),
    "outside_bar": ("neutral", 2, "Outside bar: range covers the whole previous bar's range", _d(**NOISE)),
    "narrow_range": ("neutral", 1, "Narrow range: the narrowest high-low range of the last `period` bars (NR7 when period=7)", _d(period=7)),
    # ---- three candles ----
    "morning_star": ("bullish", 3, "Morning star: long down candle, small body gapping lower, long up candle recovering into the first body", _d(long_pct=50.0, small_pct=30.0, recover_pct=50.0, **NOISE, **CTX)),
    "evening_star": ("bearish", 3, "Evening star: long up candle, small body gapping higher, long down candle falling into the first body", _d(long_pct=50.0, small_pct=30.0, recover_pct=50.0, **NOISE, **CTX)),
    "morning_doji_star": ("bullish", 3, "Morning doji star: a morning star whose middle candle is a doji", _d(long_pct=50.0, doji_pct=5.0, recover_pct=50.0, **NOISE, **CTX)),
    "evening_doji_star": ("bearish", 3, "Evening doji star: an evening star whose middle candle is a doji", _d(long_pct=50.0, doji_pct=5.0, recover_pct=50.0, **NOISE, **CTX)),
    "bullish_abandoned_baby": ("bullish", 3, "Bullish abandoned baby: doji gapping below both neighbours' shadows, then an up candle", _d(doji_pct=5.0, **NOISE, **CTX)),
    "bearish_abandoned_baby": ("bearish", 3, "Bearish abandoned baby: doji gapping above both neighbours' shadows, then a down candle", _d(doji_pct=5.0, **NOISE, **CTX)),
    "three_white_soldiers": ("bullish", 3, "Three white soldiers: three long up candles, each opening inside the last body and closing higher", _d(long_pct=50.0, tiny_pct=25.0, **NOISE)),
    "three_black_crows": ("bearish", 3, "Three black crows: three long down candles, each opening inside the last body and closing lower", _d(long_pct=50.0, tiny_pct=25.0, **NOISE)),
    "three_inside_up": ("bullish", 3, "Three inside up: bullish harami confirmed by a close above the first candle's open", _d(long_pct=50.0, **NOISE, **CTX)),
    "three_inside_down": ("bearish", 3, "Three inside down: bearish harami confirmed by a close below the first candle's open", _d(long_pct=50.0, **NOISE, **CTX)),
    "three_outside_up": ("bullish", 3, "Three outside up: bullish engulfing confirmed by a higher close", _d(**NOISE, **CTX)),
    "three_outside_down": ("bearish", 3, "Three outside down: bearish engulfing confirmed by a lower close", _d(**NOISE, **CTX)),
    # ---- five candles ----
    "rising_three_methods": ("bullish", 5, "Rising three methods: long up candle, three small down candles inside its range, then a new high close", _d(long_pct=60.0, small_pct=40.0, **NOISE)),
    "falling_three_methods": ("bearish", 5, "Falling three methods: long down candle, three small up candles inside its range, then a new low close", _d(long_pct=60.0, small_pct=40.0, **NOISE)),
}


def _detect(df, name, P):
    o, h, l, c = (df[k].astype(float) for k in ("Open", "High", "Low", "Close"))
    r = (h - l).where(h > l)
    body = (c - o).abs()
    bull, bear = c > o, c < o
    top, bot = np.maximum(o, c), np.minimum(o, c)
    body_r = body / r * 100
    up_r = (h - top) / r * 100
    lo_r = (bot - l) / r * 100
    S = lambda x, k=1: x.shift(k)
    v = lambda k, d: float(P.get(k, d))
    doji, small = body_r <= v("doji_pct", 5), body_r <= v("small_pct", 30)
    long_ = body_r >= v("long_pct", 60)
    tol = v("tol_pct", 0.1) / 100
    near = lambda a, b: (a - b).abs() <= tol * c
    big_enough = (h - l) / c * 100 >= v("min_range_pct", 0)
    n = PATTERNS[name][1]
    tb = int(v("trend_bars", 0))
    if tb > 0:
        move = (c.shift(n) / c.shift(n + tb) - 1) * 100               # move into the pattern, ending just before its first candle
        after_fall, after_rise = move <= -v("trend_pct", 1), move >= v("trend_pct", 1)
    else:
        after_fall = after_rise = pd.Series(True, index=df.index)
    o1, h1, l1, c1, top1, bot1, bull1, bear1, long1, small1, doji1 = (S(x) for x in (o, h, l, c, top, bot, bull, bear, long_, small, doji))
    o2, h2, l2, c2, top2, bot2, bull2, bear2, long2, small2, doji2 = (S(x, 2) for x in (o, h, l, c, top, bot, bull, bear, long_, small, doji))
    gap = v("gap_pct", 0) / 100

    if name == "doji": f = doji
    elif name == "long_legged_doji": f = doji & (up_r >= v("shadow_pct", 30)) & (lo_r >= v("shadow_pct", 30))
    elif name == "dragonfly_doji": f = doji & (lo_r >= v("shadow_pct", 60)) & (up_r <= v("tiny_pct", 10)) & after_fall
    elif name == "gravestone_doji": f = doji & (up_r >= v("shadow_pct", 60)) & (lo_r <= v("tiny_pct", 10)) & after_rise
    elif name in ("hammer", "hanging_man"):
        f = small & (lo_r >= v("shadow_pct", 60)) & (up_r <= v("tiny_pct", 10)) & (after_fall if name == "hammer" else after_rise)
    elif name in ("inverted_hammer", "shooting_star"):
        f = small & (up_r >= v("shadow_pct", 60)) & (lo_r <= v("tiny_pct", 10)) & (after_fall if name == "inverted_hammer" else after_rise)
    elif name == "bullish_marubozu": f = bull & (body_r >= v("long_pct", 95))
    elif name == "bearish_marubozu": f = bear & (body_r >= v("long_pct", 95))
    elif name == "long_bullish_candle": f = bull & long_
    elif name == "long_bearish_candle": f = bear & long_
    elif name == "bullish_candle_pct": f = (c / o - 1) * 100 >= v("min_pct", 1)
    elif name == "bearish_candle_pct": f = (1 - c / o) * 100 >= v("min_pct", 1)
    elif name == "spinning_top": f = small & ~doji & (up_r >= v("shadow_pct", 25)) & (lo_r >= v("shadow_pct", 25))
    elif name == "bullish_belt_hold": f = bull & long_ & (lo_r <= v("tiny_pct", 5)) & after_fall
    elif name == "bearish_belt_hold": f = bear & long_ & (up_r <= v("tiny_pct", 5)) & after_rise
    elif name == "bullish_engulfing":
        f = bear1 & bull & (o <= c1) & (c >= o1) & (body >= S(body) * v("engulf_pct", 100) / 100) & after_fall
    elif name == "bearish_engulfing":
        f = bull1 & bear & (o >= c1) & (c <= o1) & (body >= S(body) * v("engulf_pct", 100) / 100) & after_rise
    elif name == "bullish_harami": f = bear1 & long1 & bull & (o > c1) & (c < o1) & after_fall
    elif name == "bearish_harami": f = bull1 & long1 & bear & (o < c1) & (c > o1) & after_rise
    elif name == "bullish_harami_cross": f = bear1 & long1 & doji & (top < top1) & (bot > bot1) & after_fall
    elif name == "bearish_harami_cross": f = bull1 & long1 & doji & (top < top1) & (bot > bot1) & after_rise
    elif name == "piercing_line":
        f = bear1 & long1 & bull & (o <= c1 * (1 - gap)) & (c > c1 + (o1 - c1) * v("pierce_pct", 50) / 100) & (c < o1) & after_fall
    elif name == "dark_cloud_cover":
        f = bull1 & long1 & bear & (o >= c1 * (1 + gap)) & (c < c1 - (c1 - o1) * v("pierce_pct", 50) / 100) & (c > o1) & after_rise
    elif name == "tweezer_bottom": f = bear1 & bull & near(l, l1) & after_fall
    elif name == "tweezer_top": f = bull1 & bear & near(h, h1) & after_rise
    elif name == "bullish_kicker": f = bear1 & long1 & bull & long_ & (o >= o1)
    elif name == "bearish_kicker": f = bull1 & long1 & bear & long_ & (o <= o1)
    elif name == "bullish_counterattack": f = bear1 & long1 & bull & long_ & (o < c1) & near(c, c1) & after_fall
    elif name == "bearish_counterattack": f = bull1 & long1 & bear & long_ & (o > c1) & near(c, c1) & after_rise
    elif name == "matching_low": f = bear1 & bear & near(c, c1) & after_fall
    elif name == "matching_high": f = bull1 & bull & near(c, c1) & after_rise
    elif name == "homing_pigeon": f = bear1 & bear & (o < o1) & (c > c1) & after_fall
    elif name == "bullish_separating_lines": f = bear1 & long1 & bull & long_ & near(o, o1) & (c.shift(2) / c.shift(2 + tb) - 1 >= v("trend_pct", 1) / 100 if tb > 0 else True)
    elif name == "bearish_separating_lines": f = bull1 & long1 & bear & long_ & near(o, o1) & (c.shift(2) / c.shift(2 + tb) - 1 <= -v("trend_pct", 1) / 100 if tb > 0 else True)
    elif name == "on_neck": f = bear1 & long1 & bull & (o < l1) & near(c, l1)
    elif name == "inside_bar": f = (h < h1) & (l > l1)
    elif name == "outside_bar": f = (h > h1) & (l < l1)
    elif name == "narrow_range":
        k = int(v("period", 7)); f = (h - l) <= (h - l).rolling(k).min()
    elif name in ("morning_star", "morning_doji_star"):
        mid = small1 if name == "morning_star" else doji1
        f = bear2 & long2 & mid & (top1 < c2 * (1 - gap)) & bull & long_ & (c > c2 + (o2 - c2) * v("recover_pct", 50) / 100) & after_fall
    elif name in ("evening_star", "evening_doji_star"):
        mid = small1 if name == "evening_star" else doji1
        f = bull2 & long2 & mid & (bot1 > c2 * (1 + gap)) & bear & long_ & (c < c2 - (c2 - o2) * v("recover_pct", 50) / 100) & after_rise
    elif name == "bullish_abandoned_baby": f = bear2 & doji1 & (h1 < l2) & (h1 < l) & bull & after_fall
    elif name == "bearish_abandoned_baby": f = bull2 & doji1 & (l1 > h2) & (l1 > h) & bear & after_rise
    elif name == "three_white_soldiers":
        t = v("tiny_pct", 25)
        f = bull & bull1 & bull2 & long_ & long1 & long2 & (c > c1) & (c1 > c2) & (o > o1) & (o < c1) & (o1 > o2) & (o1 < c2) & (up_r <= t) & (S(up_r) <= t) & (S(up_r, 2) <= t)
    elif name == "three_black_crows":
        t = v("tiny_pct", 25)
        f = bear & bear1 & bear2 & long_ & long1 & long2 & (c < c1) & (c1 < c2) & (o < o1) & (o > c1) & (o1 < o2) & (o1 > c2) & (lo_r <= t) & (S(lo_r) <= t) & (S(lo_r, 2) <= t)
    elif name == "three_inside_up": f = bear2 & long2 & bull1 & (o1 > c2) & (c1 < o2) & bull & (c > o2) & after_fall
    elif name == "three_inside_down": f = bull2 & long2 & bear1 & (o1 < c2) & (c1 > o2) & bear & (c < o2) & after_rise
    elif name == "three_outside_up": f = bear2 & bull1 & (o1 <= c2) & (c1 >= o2) & bull & (c > c1) & after_fall
    elif name == "three_outside_down": f = bull2 & bear1 & (o1 >= c2) & (c1 <= o2) & bear & (c < c1) & after_rise
    elif name in ("rising_three_methods", "falling_three_methods"):
        up = name.startswith("rising")
        S4 = lambda x: S(x, 4)
        inside = lambda k: (S(h, k) <= S(h, 4)) & (S(l, k) >= S(l, 4))
        smalls = S(small, 1) & S(small, 2) & S(small, 3) & inside(1) & inside(2) & inside(3)
        if up: f = S4(bull) & S4(long_) & S(bear, 1) & S(bear, 2) & S(bear, 3) & smalls & bull & (c > S4(c))
        else: f = S4(bear) & S4(long_) & S(bull, 1) & S(bull, 2) & S(bull, 3) & smalls & bear & (c < S4(c))
    else:
        raise ValueError(f"Unknown candlestick pattern '{name}'.")
    if not isinstance(f, pd.Series):
        f = pd.Series(bool(f), index=df.index)
    f = (f & big_enough) if name not in ("bullish_candle_pct", "bearish_candle_pct", "narrow_range") else f
    out = f.fillna(False).astype(float)
    need = n - 1 + (tb if tb > 0 else 0) + (int(v("period", 0)) if name == "narrow_range" else 0)
    out.iloc[:max(need, 0)] = np.nan
    return out


def pattern_series(df, name, params):
    return _detect(df, name, params)


def catalog_entries():
    out = {}
    for name, (bias, n, desc, params) in PATTERNS.items():
        out["cdl_" + name] = {"group": "Candlestick patterns", "desc": f"{desc}. 1 on the bar that completes the pattern, otherwise 0. Percent thresholds are adjustable.",
                              "params": dict(params), "unit": "0/1", "pattern": bias, "candles": n}
    out["cdl_bullish_count"] = {"group": "Candlestick patterns", "desc": "How many bullish patterns (default settings) completed on this bar", "params": {}, "unit": "count", "pattern": "bullish"}
    out["cdl_bearish_count"] = {"group": "Candlestick patterns", "desc": "How many bearish patterns (default settings) completed on this bar", "params": {}, "unit": "count", "pattern": "bearish"}
    out["candle_body_pct"] = {"group": "Candle measures", "desc": "Signed body size: (close - open) / open in %. Positive on up candles", "params": {}, "unit": "%"}
    out["candle_upper_shadow_pct"] = {"group": "Candle measures", "desc": "Upper shadow as % of close", "params": {}, "unit": "%"}
    out["candle_lower_shadow_pct"] = {"group": "Candle measures", "desc": "Lower shadow as % of close", "params": {}, "unit": "%"}
    out["candle_body_to_range_pct"] = {"group": "Candle measures", "desc": "Body as % of the high-low range (100 = no shadows, 0 = doji)", "params": {}, "unit": "%"}
    out["candle_close_location_pct"] = {"group": "Candle measures", "desc": "Where the close sits in the bar's range: 0 = at the low, 100 = at the high", "params": {}, "unit": "%"}
    out["bull_candle_streak"] = {"group": "Candle measures", "desc": "Number of consecutive up candles (close above open) ending on this bar", "params": {}, "unit": "bars"}
    out["bear_candle_streak"] = {"group": "Candle measures", "desc": "Number of consecutive down candles (close below open) ending on this bar", "params": {}, "unit": "bars"}
    return out


def compute_candle(df, name, params):
    """Handle every candlestick indicator name; returns None if `name` is not one of them."""
    o, h, l, c = (df[k].astype(float) for k in ("Open", "High", "Low", "Close"))
    if name.startswith("cdl_") and name[4:] in PATTERNS:
        return _detect(df, name[4:], {**PATTERNS[name[4:]][3], **params})
    if name in ("cdl_bullish_count", "cdl_bearish_count"):
        want = "bullish" if name == "cdl_bullish_count" else "bearish"
        total = sum(_detect(df, k, PATTERNS[k][3]).fillna(0) for k, v in PATTERNS.items() if v[0] == want and k not in ("bullish_candle_pct", "bearish_candle_pct", "long_bullish_candle", "long_bearish_candle", "bullish_marubozu", "bearish_marubozu"))
        total.iloc[:8] = np.nan
        return total.astype(float)
    if name == "candle_body_pct": return (c / o - 1) * 100
    if name == "candle_upper_shadow_pct": return (h - np.maximum(o, c)) / c * 100
    if name == "candle_lower_shadow_pct": return (np.minimum(o, c) - l) / c * 100
    if name == "candle_body_to_range_pct": return (c - o).abs() / (h - l).where(h > l) * 100
    if name == "candle_close_location_pct": return (c - l) / (h - l).where(h > l) * 100
    if name in ("bull_candle_streak", "bear_candle_streak"):
        flag = (c > o) if name.startswith("bull") else (c < o)
        grp = (~flag).cumsum()
        return flag.astype(float).groupby(grp).cumsum()
    return None
