"""Indicator catalogue and causal indicator calculations.

Every function here uses only data up to and including bar T when it produces
the value for bar T (rolling / ewm / shift(+n) only, never shift(-n)).
Percent-type indicators are returned in percent units (2.0 means 2%).
"""
import numpy as np
import pandas as pd

TRADING_DAYS = 252

# name -> description, params (with defaults), unit, requirements
CATALOG = {
    # --- price fields ---
    "close": {"group": "Price", "desc": "Closing price", "params": {}, "unit": "price"},
    "open": {"group": "Price", "desc": "Opening price", "params": {}, "unit": "price"},
    "high": {"group": "Price", "desc": "High price", "params": {}, "unit": "price"},
    "low": {"group": "Price", "desc": "Low price", "params": {}, "unit": "price"},
    # --- moving averages ---
    "sma": {"group": "Moving averages", "desc": "Simple moving average of close", "params": {"period": 20}, "unit": "price", "overlay": True},
    "ema": {"group": "Moving averages", "desc": "Exponential moving average of close", "params": {"period": 20}, "unit": "price", "overlay": True},
    "wma": {"group": "Moving averages", "desc": "Linearly weighted moving average of close", "params": {"period": 20}, "unit": "price", "overlay": True},
    "vwma": {"group": "Moving averages", "desc": "Volume-weighted moving average", "params": {"period": 20}, "unit": "price", "needs_volume": True, "overlay": True},
    "hma": {"group": "Moving averages", "desc": "Hull moving average (fast, low lag)", "params": {"period": 20}, "unit": "price", "overlay": True},
    "dema": {"group": "Moving averages", "desc": "Double exponential moving average", "params": {"period": 20}, "unit": "price", "overlay": True},
    "tema": {"group": "Moving averages", "desc": "Triple exponential moving average", "params": {"period": 20}, "unit": "price", "overlay": True},
    "vwap": {"group": "Volume", "desc": "Volume-weighted average price. On intraday bars it restarts every session; on daily or weekly bars it is the rolling N-bar VWAP of the typical price (high+low+close)/3", "params": {"period": 20}, "unit": "price", "needs_volume": True, "overlay": True},
    "vwap_dist_pct": {"group": "Volume", "desc": "Close distance from VWAP, in %", "params": {"period": 20}, "unit": "%", "needs_volume": True},
    "mfi": {"group": "Volume", "desc": "Money Flow Index (volume-weighted RSI)", "params": {"period": 14}, "unit": "0-100", "needs_volume": True},
    "cmf": {"group": "Volume", "desc": "Chaikin Money Flow", "params": {"period": 20}, "unit": "-1..1", "needs_volume": True},
    # --- trend strength ---
    "adx": {"group": "Trend", "desc": "Average Directional Index: trend strength, not direction (above about 25 is often read as trending)", "params": {"period": 14}, "unit": "0-100"},
    "plus_di": {"group": "Trend", "desc": "Positive directional indicator (+DI)", "params": {"period": 14}, "unit": "0-100"},
    "minus_di": {"group": "Trend", "desc": "Negative directional indicator (-DI)", "params": {"period": 14}, "unit": "0-100"},
    "aroon_up": {"group": "Trend", "desc": "Aroon Up: how recently the highest high of the last N bars occurred", "params": {"period": 25}, "unit": "0-100"},
    "aroon_down": {"group": "Trend", "desc": "Aroon Down: how recently the lowest low of the last N bars occurred", "params": {"period": 25}, "unit": "0-100"},
    "supertrend": {"group": "Trend", "desc": "Supertrend line (ATR-based trailing band). Close above it = uptrend, below it = downtrend", "params": {"period": 10, "mult": 3.0}, "unit": "price", "overlay": True},
    "trix": {"group": "Trend", "desc": "TRIX: 1-bar % change of a triple-smoothed EMA", "params": {"period": 15}, "unit": "%"},
    # --- momentum ---
    "rsi": {"group": "Momentum", "desc": "Relative Strength Index (Wilder smoothing)", "params": {"period": 14}, "unit": "0-100"},
    "macd_line": {"group": "Momentum", "desc": "MACD line (fast EMA - slow EMA)", "params": {"fast": 12, "slow": 26}, "unit": "price"},
    "macd_signal": {"group": "Momentum", "desc": "MACD signal line", "params": {"fast": 12, "slow": 26, "signal": 9}, "unit": "price"},
    "macd_hist": {"group": "Momentum", "desc": "MACD histogram", "params": {"fast": 12, "slow": 26, "signal": 9}, "unit": "price"},
    "roc": {"group": "Momentum", "desc": "Rate of change of close over N bars", "params": {"period": 10}, "unit": "%"},
    "momentum": {"group": "Momentum", "desc": "Close minus close N bars ago", "params": {"period": 10}, "unit": "price"},
    "stoch_k": {"group": "Momentum", "desc": "Stochastic %K", "params": {"period": 14}, "unit": "0-100"},
    "stoch_d": {"group": "Momentum", "desc": "Stochastic %D (3-bar SMA of %K)", "params": {"period": 14}, "unit": "0-100"},
    "williams_r": {"group": "Momentum", "desc": "Williams %R (-100 to 0; below -80 is often read as oversold)", "params": {"period": 14}, "unit": "-100..0"},
    "stoch_rsi": {"group": "Momentum", "desc": "Stochastic of RSI", "params": {"period": 14}, "unit": "0-100"},
    "cci": {"group": "Momentum", "desc": "Commodity Channel Index", "params": {"period": 20}, "unit": "index"},
    # --- volatility ---
    "atr": {"group": "Volatility", "desc": "Average True Range (simple mean)", "params": {"period": 14}, "unit": "price"},
    "atr_pct": {"group": "Volatility", "desc": "ATR as % of close", "params": {"period": 14}, "unit": "%"},
    "stdev": {"group": "Volatility", "desc": "Rolling standard deviation of close", "params": {"period": 20}, "unit": "price"},
    "realized_vol": {"group": "Volatility", "desc": "Annualised realised volatility of daily close-to-close returns (x sqrt(252))", "params": {"period": 20}, "unit": "% annualised"},
    "vol_percentile": {"group": "Volatility", "desc": "Percentile rank (0-100) of current realised vol within the last `lookback` bars", "params": {"period": 20, "lookback": 252}, "unit": "0-100"},
    "bb_upper": {"group": "Volatility", "desc": "Bollinger upper band", "params": {"period": 20, "mult": 2.0}, "unit": "price", "overlay": True},
    "bb_mid": {"group": "Volatility", "desc": "Bollinger middle band (SMA)", "params": {"period": 20}, "unit": "price", "overlay": True},
    "bb_lower": {"group": "Volatility", "desc": "Bollinger lower band", "params": {"period": 20, "mult": 2.0}, "unit": "price", "overlay": True},
    "donchian_upper": {"group": "Volatility", "desc": "Donchian channel upper: highest high of the last N bars including the current bar", "params": {"period": 20}, "unit": "price", "overlay": True},
    "donchian_lower": {"group": "Volatility", "desc": "Donchian channel lower: lowest low of the last N bars including the current bar", "params": {"period": 20}, "unit": "price", "overlay": True},
    "donchian_mid": {"group": "Volatility", "desc": "Donchian channel midline", "params": {"period": 20}, "unit": "price", "overlay": True},
    "keltner_upper": {"group": "Volatility", "desc": "Keltner channel upper: EMA + mult x ATR", "params": {"period": 20, "mult": 2.0}, "unit": "price", "overlay": True},
    "keltner_lower": {"group": "Volatility", "desc": "Keltner channel lower: EMA - mult x ATR", "params": {"period": 20, "mult": 2.0}, "unit": "price", "overlay": True},
    "range_pct": {"group": "Volatility", "desc": "Bar range (high-low) as % of close", "params": {}, "unit": "%"},
    # --- volume ---
    "volume": {"group": "Volume", "desc": "Bar volume", "params": {}, "unit": "shares", "needs_volume": True},
    "volume_sma": {"group": "Volume", "desc": "Moving average of volume", "params": {"period": 20}, "unit": "shares", "needs_volume": True},
    "relative_volume": {"group": "Volume", "desc": "Volume divided by its N-bar average", "params": {"period": 20}, "unit": "ratio", "needs_volume": True},
    "volume_change": {"group": "Volume", "desc": "Volume change vs previous bar", "params": {}, "unit": "%", "needs_volume": True},
    "obv": {"group": "Volume", "desc": "On-balance volume", "params": {}, "unit": "shares", "needs_volume": True},
    # --- price structure ---
    "rolling_high": {"group": "Price structure", "desc": "Highest HIGH of the previous N completed bars (excludes current bar)", "params": {"period": 20}, "unit": "price", "overlay": True},
    "rolling_low": {"group": "Price structure", "desc": "Lowest LOW of the previous N completed bars (excludes current bar)", "params": {"period": 20}, "unit": "price", "overlay": True},
    "gap_pct": {"group": "Price structure", "desc": "Open vs previous close, in %", "params": {}, "unit": "%"},
    "dist_from_sma": {"group": "Price structure", "desc": "Close distance from its SMA, in %", "params": {"period": 50}, "unit": "%"},
    "zscore": {"group": "Price structure", "desc": "(Close - rolling mean) / rolling std", "params": {"period": 20}, "unit": "z"},
    "drawdown": {"group": "Price structure", "desc": "Close vs highest close of the last N bars, in % (<= 0)", "params": {"period": 252}, "unit": "%"},
    # --- benchmark relationships (need a benchmark) ---
    "beta": {"group": "Risk / market", "desc": "Rolling beta of daily returns vs the benchmark", "params": {"period": 60}, "unit": "ratio", "needs_benchmark": True},
    "correlation": {"group": "Risk / market", "desc": "Rolling correlation of daily returns vs the benchmark", "params": {"period": 60}, "unit": "-1..1", "needs_benchmark": True},
    "alpha": {"group": "Risk / market", "desc": "Rolling annualised alpha (CAPM, zero risk-free) vs the benchmark", "params": {"period": 60}, "unit": "% annualised", "needs_benchmark": True},
    "rel_strength": {"group": "Risk / market", "desc": "Asset N-bar return minus benchmark N-bar return", "params": {"period": 20}, "unit": "% points", "needs_benchmark": True},
}


def _e(group, desc, params, unit, **kw):
    return {"group": group, "desc": desc, "params": params, "unit": unit, **kw}


CATALOG.update({
    # --- more moving averages ---
    "alma": _e("Moving averages", "Arnaud Legoux moving average (Gaussian-weighted, low lag)", {"period": 9, "offset": 0.85, "sigma": 6.0}, "price", overlay=True),
    "kama": _e("Moving averages", "Kaufman adaptive moving average (speeds up in trends, slows in noise)", {"period": 10, "fast": 2, "slow": 30}, "price", overlay=True),
    "smma": _e("Moving averages", "Smoothed moving average (Wilder / RMA)", {"period": 14}, "price", overlay=True),
    "lsma": _e("Moving averages", "Least squares moving average (end point of the N-bar regression line)", {"period": 25}, "price", overlay=True),
    "hamming_ma": _e("Moving averages", "Hamming-window weighted moving average", {"period": 20}, "price", overlay=True),
    "ma_channel_upper": _e("Moving averages", "Moving average channel upper: SMA of highs", {"period": 20}, "price", overlay=True),
    "ma_channel_lower": _e("Moving averages", "Moving average channel lower: SMA of lows", {"period": 20}, "price", overlay=True),
    "envelope_upper": _e("Moving averages", "Envelope upper: SMA x (1 + pct/100)", {"period": 20, "pct": 10.0}, "price", overlay=True),
    "envelope_lower": _e("Moving averages", "Envelope lower: SMA x (1 - pct/100)", {"period": 20, "pct": 10.0}, "price", overlay=True),
    "guppy_short": _e("Moving averages", "Guppy multiple MA, short group: average of EMAs 3,5,8,10,12,15", {}, "price", overlay=True),
    "guppy_long": _e("Moving averages", "Guppy multiple MA, long group: average of EMAs 30,35,40,45,50,60", {}, "price", overlay=True),
    "alligator_jaw": _e("Moving averages", "Williams Alligator jaw: 13-bar smoothed MA of median price, shifted 8 bars", {}, "price", overlay=True),
    "alligator_teeth": _e("Moving averages", "Williams Alligator teeth: 8-bar smoothed MA of median price, shifted 5 bars", {}, "price", overlay=True),
    "alligator_lips": _e("Moving averages", "Williams Alligator lips: 5-bar smoothed MA of median price, shifted 3 bars", {}, "price", overlay=True),
    "ichimoku_tenkan": _e("Trend", "Ichimoku conversion line (midpoint of the N-bar high/low)", {"period": 9}, "price", overlay=True),
    "ichimoku_kijun": _e("Trend", "Ichimoku base line (midpoint of the N-bar high/low)", {"period": 26}, "price", overlay=True),
    "ichimoku_span_a": _e("Trend", "Ichimoku cloud edge A as drawn on the current bar (computed `disp` bars ago, so no look-ahead)", {"tenkan": 9, "kijun": 26, "disp": 26}, "price", overlay=True),
    "ichimoku_span_b": _e("Trend", "Ichimoku cloud edge B as drawn on the current bar (computed `disp` bars ago, so no look-ahead)", {"period": 52, "disp": 26}, "price", overlay=True),
    "psar": _e("Trend", "Parabolic SAR (stop-and-reverse dots)", {"step": 0.02, "max_step": 0.2}, "price", overlay=True),
    "aroon_osc": _e("Trend", "Aroon oscillator: Aroon Up - Aroon Down", {"period": 25}, "-100..100"),
    "vortex_plus": _e("Trend", "Vortex indicator VI+", {"period": 14}, "ratio"),
    "vortex_minus": _e("Trend", "Vortex indicator VI-", {"period": 14}, "ratio"),
    "trend_strength_index": _e("Trend", "Trend strength index: correlation of close with time over N bars (-1..1)", {"period": 14}, "-1..1"),
    "linreg_slope": _e("Trend", "Linear regression slope of close over N bars (price per bar)", {"period": 20}, "price/bar"),
    "chop_zone": _e("Trend", "Chop zone: angle in degrees of the 34-bar EMA, scaled by the 34-bar price range (approximation of the TradingView script)", {"period": 34}, "degrees"),
    "choppiness_index": _e("Trend", "Choppiness index (100 = very choppy, 0 = strongly trending)", {"period": 14}, "0-100"),
    "bbtrend": _e("Trend", "BBTrend: difference between short and long Bollinger band spreads", {"short": 20, "long": 50, "mult": 2.0}, "%"),
    "pivot_pp": _e("Price structure", "Pivot point of the previous N bars: (H+L+C)/3", {"period": 5}, "price", overlay=True),
    "pivot_r1": _e("Price structure", "Pivot resistance 1 of the previous N bars", {"period": 5}, "price", overlay=True),
    "pivot_r2": _e("Price structure", "Pivot resistance 2 of the previous N bars", {"period": 5}, "price", overlay=True),
    "pivot_s1": _e("Price structure", "Pivot support 1 of the previous N bars", {"period": 5}, "price", overlay=True),
    "pivot_s2": _e("Price structure", "Pivot support 2 of the previous N bars", {"period": 5}, "price", overlay=True),
    "high_52w": _e("Price structure", "52-week high (252 bars, including the current bar)", {"period": 252}, "price", overlay=True),
    "low_52w": _e("Price structure", "52-week low (252 bars, including the current bar)", {"period": 252}, "price", overlay=True),
    "dist_52w_high": _e("Price structure", "Close vs 52-week high, in % (<= 0)", {"period": 252}, "%"),
    "dist_52w_low": _e("Price structure", "Close vs 52-week low, in % (>= 0)", {"period": 252}, "%"),
    "fractal_high": _e("Price structure", "Latest confirmed Williams fractal high (confirmed 2 bars after it forms)", {}, "price", overlay=True),
    "fractal_low": _e("Price structure", "Latest confirmed Williams fractal low (confirmed 2 bars after it forms)", {}, "price", overlay=True),
    "zigzag_pivot": _e("Price structure", "Last confirmed ZigZag pivot: a pivot is fixed only once price reverses by dev%, so it never repaints", {"dev_pct": 5.0}, "price", overlay=True),
    "median_price": _e("Price", "Median price (high+low)/2", {}, "price", overlay=True),
    "typical_price": _e("Price", "Typical price (high+low+close)/3", {}, "price", overlay=True),
    "std_error_band_upper": _e("Volatility", "Standard error band upper: LSMA + mult x standard error", {"period": 21, "mult": 2.0}, "price", overlay=True),
    "std_error_band_lower": _e("Volatility", "Standard error band lower: LSMA - mult x standard error", {"period": 21, "mult": 2.0}, "price", overlay=True),
    # --- momentum / oscillators ---
    "awesome_osc": _e("Momentum", "Awesome oscillator: SMA5 - SMA34 of median price", {"fast": 5, "slow": 34}, "price"),
    "accelerator_osc": _e("Momentum", "Accelerator oscillator: AO minus its 5-bar SMA", {"fast": 5, "slow": 34}, "price"),
    "balance_of_power": _e("Momentum", "Balance of power: SMA of (close-open)/(high-low)", {"period": 14}, "-1..1"),
    "cmo": _e("Momentum", "Chande momentum oscillator", {"period": 9}, "-100..100"),
    "connors_rsi": _e("Momentum", "Connors RSI: average of RSI(3), RSI of up/down streak(2) and 100-bar percent rank of 1-bar ROC", {"rsi": 3, "streak": 2, "rank": 100}, "0-100"),
    "coppock": _e("Momentum", "Coppock curve: WMA of (ROC14 + ROC11)", {"wma": 10, "long": 14, "short": 11}, "%"),
    "dpo": _e("Momentum", "Detrended price oscillator: close from N/2+1 bars ago minus the SMA", {"period": 20}, "price"),
    "fisher": _e("Momentum", "Fisher transform", {"period": 9}, "index"),
    "fisher_signal": _e("Momentum", "Fisher transform signal (previous bar's value)", {"period": 9}, "index"),
    "price_osc": _e("Momentum", "Price oscillator (PPO): (fast EMA - slow EMA) / slow EMA", {"fast": 12, "slow": 26}, "%"),
    "rank_corr": _e("Momentum", "Rank correlation index: Spearman correlation of close with time over N bars", {"period": 14}, "-1..1"),
    "rvgi": _e("Momentum", "Relative vigor index", {"period": 10}, "index"),
    "rvgi_signal": _e("Momentum", "Relative vigor index signal line", {"period": 10}, "index"),
    "rvi": _e("Momentum", "Relative volatility index (RSI of standard deviation)", {"period": 10, "stdev": 10}, "0-100"),
    "tsi": _e("Momentum", "True strength index", {"long": 25, "short": 13}, "index"),
    "smi_ergodic": _e("Momentum", "SMI ergodic oscillator (TSI with 5/20 smoothing)", {"long": 20, "short": 5}, "index"),
    "smi_ergodic_signal": _e("Momentum", "SMI ergodic signal line (EMA of the oscillator)", {"long": 20, "short": 5, "signal": 5}, "index"),
    "ultimate_osc": _e("Momentum", "Ultimate oscillator (7/14/28 weighted buying pressure)", {"short": 7, "mid": 14, "long": 28}, "0-100"),
    "knowles_note": None,
})
CATALOG.pop("knowles_note")
CATALOG.update({
    # --- volatility ---
    "adr": _e("Volatility", "Average daily range: mean of (high - low) over N bars", {"period": 14}, "price"),
    "bb_width": _e("Volatility", "Bollinger band width: (upper - lower) / middle, in %", {"period": 20, "mult": 2.0}, "%"),
    "bb_percent_b": _e("Volatility", "Bollinger %B: where close sits between the bands (0 = lower, 1 = upper)", {"period": 20, "mult": 2.0}, "ratio"),
    "hist_vol": _e("Volatility", "Historical volatility: annualised stdev of log returns, in %", {"period": 10}, "% annualised"),
    "vol_close_to_close": _e("Volatility", "Close-to-close volatility (annualised, mean-adjusted), in %", {"period": 20}, "% annualised"),
    "vol_zero_trend": _e("Volatility", "Zero-trend close-to-close volatility (annualised, mean not removed), in %", {"period": 20}, "% annualised"),
    "vol_ohlc": _e("Volatility", "OHLC (Garman-Klass) volatility, annualised, in %", {"period": 20}, "% annualised"),
    "mass_index": _e("Volatility", "Mass index: sum of EMA9(range) / EMA9(EMA9(range)) over N bars", {"period": 25}, "index"),
    "std_error": _e("Volatility", "Standard error of the N-bar linear regression of close", {"period": 21}, "price"),
    # --- volume ---
    "accum_dist": _e("Volume", "Accumulation/distribution line", {}, "shares", needs_volume=True),
    "chaikin_osc": _e("Volume", "Chaikin oscillator: EMA3 - EMA10 of the A/D line", {"fast": 3, "slow": 10}, "shares", needs_volume=True),
    "ease_of_movement": _e("Volume", "Ease of movement (SMA, volume scaled by 10,000)", {"period": 14}, "index", needs_volume=True),
    "force_index": _e("Volume", "Elder's force index (EMA of change x volume)", {"period": 13}, "shares", needs_volume=True),
    "klinger": _e("Volume", "Klinger oscillator (EMA34 - EMA55 of volume force)", {"fast": 34, "slow": 55}, "shares", needs_volume=True),
    "klinger_signal": _e("Volume", "Klinger signal line (EMA13)", {"fast": 34, "slow": 55, "signal": 13}, "shares", needs_volume=True),
    "net_volume": _e("Volume", "Net volume: +volume on up bars, -volume on down bars", {}, "shares", needs_volume=True),
    "pvt": _e("Volume", "Price volume trend (cumulative % change x volume)", {}, "shares", needs_volume=True),
    "volume_osc": _e("Volume", "Volume oscillator: (fast SMA - slow SMA) / slow SMA of volume", {"fast": 5, "slow": 10}, "%", needs_volume=True),
    "asi": _e("Trend", "Accumulative swing index (Wilder) with a 10% limit move", {"limit_pct": 10.0}, "index"),
    # --- need the benchmark ---
    "ratio_to_benchmark": _e("Risk / market", "Close divided by the benchmark close (relative price ratio)", {}, "ratio", needs_benchmark=True),
    "spread_to_benchmark": _e("Risk / market", "Close minus the benchmark close", {}, "price", needs_benchmark=True),
})

from .candlestick_patterns import catalog_entries as _cdl_catalog, compute_candle as _compute_candle

CATALOG.update(_cdl_catalog())

PRICE_FIELDS = {"close", "open", "high", "low"}


def _p(spec, name, default=None):
    return spec.get("params", {}).get(name, default)


def _tr(df):
    prev = df["Close"].shift(1)
    return pd.concat([df["High"] - df["Low"], (df["High"] - prev).abs(), (df["Low"] - prev).abs()], axis=1).max(axis=1)


def _rsi(close, n):
    d = close.diff()
    gain = d.clip(lower=0).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    loss = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    rs = gain / loss.replace(0, np.nan)
    out = 100 - 100 / (1 + rs)
    out[(loss == 0) & (gain > 0)] = 100.0
    return out


def _realized_vol(close, n):
    return close.pct_change().rolling(n).std() * np.sqrt(TRADING_DAYS) * 100


def _wma(x, n):
    w = np.arange(1, n + 1)
    return x.rolling(n).apply(lambda a: np.dot(a, w) / w.sum(), raw=True)


def _wilder(x, n):
    return x.ewm(alpha=1.0 / n, adjust=False, min_periods=n).mean()


def _directional(df, n):
    """Wilder +DI, -DI and ADX."""
    h, l = df["High"], df["Low"]
    up, down = h.diff(), -l.diff()
    plus_dm = pd.Series(np.where((up > down) & (up > 0), up, 0.0), index=df.index)
    minus_dm = pd.Series(np.where((down > up) & (down > 0), down, 0.0), index=df.index)
    atr = _wilder(_tr(df), n)
    plus_di = 100 * _wilder(plus_dm, n) / atr
    minus_di = 100 * _wilder(minus_dm, n) / atr
    dx = 100 * (plus_di - minus_di).abs() / (plus_di + minus_di).replace(0, np.nan)
    return plus_di, minus_di, _wilder(dx.fillna(0).where(plus_di.notna()), n)


def _vwap(df, n):
    tp = (df["High"] + df["Low"] + df["Close"]) / 3
    v = df["Volume"].replace(0, np.nan)
    pv = tp * v
    idx = df.index
    intraday = hasattr(idx, "normalize") and len(idx) > 1 and bool((idx != idx.normalize()).any())
    if intraday:                                    # session VWAP: restarts every calendar day
        day = idx.normalize()
        return pv.groupby(day).cumsum() / v.groupby(day).cumsum()
    return pv.rolling(n, min_periods=n).sum() / v.rolling(n, min_periods=n).sum()


def _supertrend(df, n, mult):
    h, l, c = df["High"].to_numpy(), df["Low"].to_numpy(), df["Close"].to_numpy()
    atr = _wilder(_tr(df), n).to_numpy()
    hl2 = (h + l) / 2
    upper, lower = hl2 + mult * atr, hl2 - mult * atr
    out = np.full(len(c), np.nan)
    fu, fl, trend = np.nan, np.nan, 1
    for i in range(len(c)):
        if np.isnan(atr[i]):
            continue
        if np.isnan(fu):
            fu, fl = upper[i], lower[i]
        else:
            fu = upper[i] if (upper[i] < fu or c[i - 1] > fu) else fu
            fl = lower[i] if (lower[i] > fl or c[i - 1] < fl) else fl
        if trend == 1 and c[i] < fl:
            trend = -1
        elif trend == -1 and c[i] > fu:
            trend = 1
        out[i] = fl if trend == 1 else fu
    return pd.Series(out, index=df.index)


def compute_indicator(df, name, params, benchmark=None):
    """Return a float Series aligned to df.index for one indicator."""
    spec = {"params": params}
    c, o, h, l = df["Close"], df["Open"], df["High"], df["Low"]
    v = df["Volume"] if "Volume" in df.columns else pd.Series(np.nan, index=df.index)
    n = int(_p(spec, "period", 20) or 20)

    if name in PRICE_FIELDS:
        return df[name.capitalize()].astype(float)
    if name == "sma":
        return c.rolling(n).mean()
    if name == "ema":
        return c.ewm(span=n, adjust=False, min_periods=n).mean()
    if name == "wma":
        w = np.arange(1, n + 1)
        return c.rolling(n).apply(lambda x: np.dot(x, w) / w.sum(), raw=True)
    if name == "vwma":
        return (c * v).rolling(n).sum() / v.rolling(n).sum()
    if name == "hma":
        return _wma(2 * _wma(c, max(n // 2, 1)) - _wma(c, n), max(int(round(n ** 0.5)), 1))
    if name in ("dema", "tema"):
        e1 = c.ewm(span=n, adjust=False, min_periods=n).mean()
        e2 = e1.ewm(span=n, adjust=False, min_periods=n).mean()
        if name == "dema":
            return 2 * e1 - e2
        e3 = e2.ewm(span=n, adjust=False, min_periods=n).mean()
        return 3 * e1 - 3 * e2 + e3
    if name == "vwap":
        return _vwap(df, n)
    if name == "vwap_dist_pct":
        return (c / _vwap(df, n) - 1) * 100
    if name in ("mfi", "cmf"):
        tp = (h + l + c) / 3
        if name == "mfi":
            flow = tp * v
            pos = flow.where(tp.diff() > 0, 0.0).rolling(n).sum()
            neg = flow.where(tp.diff() < 0, 0.0).rolling(n).sum()
            return 100 - 100 / (1 + pos / neg.replace(0, np.nan))
        mfv = ((c - l) - (h - c)) / (h - l).replace(0, np.nan) * v
        return mfv.rolling(n).sum() / v.rolling(n).sum()
    if name in ("adx", "plus_di", "minus_di"):
        pdi, mdi, adx = _directional(df, n)
        return {"adx": adx, "plus_di": pdi, "minus_di": mdi}[name]
    if name in ("aroon_up", "aroon_down"):
        src, pick = (h, np.argmax) if name == "aroon_up" else (l, np.argmin)
        return src.rolling(n + 1).apply(lambda a: 100.0 * pick(a) / n, raw=True)
    if name == "supertrend":
        return _supertrend(df, n, float(_p(spec, "mult", 3.0)))
    if name == "trix":
        e = c.ewm(span=n, adjust=False, min_periods=n).mean()
        e = e.ewm(span=n, adjust=False, min_periods=n).mean().ewm(span=n, adjust=False, min_periods=n).mean()
        return e.pct_change(fill_method=None) * 100
    if name == "williams_r":
        hh, ll = h.rolling(n).max(), l.rolling(n).min()
        return -100 * (hh - c) / (hh - ll).replace(0, np.nan)
    if name == "stoch_rsi":
        r = _rsi(c, n)
        lo, hi = r.rolling(n).min(), r.rolling(n).max()
        return 100 * (r - lo) / (hi - lo).replace(0, np.nan)
    if name in ("donchian_upper", "donchian_lower", "donchian_mid"):
        hh, ll = h.rolling(n).max(), l.rolling(n).min()
        return {"donchian_upper": hh, "donchian_lower": ll, "donchian_mid": (hh + ll) / 2}[name]
    if name in ("keltner_upper", "keltner_lower"):
        mid, band = c.ewm(span=n, adjust=False, min_periods=n).mean(), _tr(df).rolling(n).mean() * float(_p(spec, "mult", 2.0))
        return mid + band if name == "keltner_upper" else mid - band
    if name == "rsi":
        return _rsi(c, n)
    if name in ("macd_line", "macd_signal", "macd_hist"):
        fast, slow, sig = int(_p(spec, "fast", 12)), int(_p(spec, "slow", 26)), int(_p(spec, "signal", 9))
        line = c.ewm(span=fast, adjust=False, min_periods=fast).mean() - c.ewm(span=slow, adjust=False, min_periods=slow).mean()
        signal = line.ewm(span=sig, adjust=False, min_periods=sig).mean()
        return {"macd_line": line, "macd_signal": signal, "macd_hist": line - signal}[name]
    if name == "roc":
        return (c / c.shift(n) - 1) * 100
    if name == "momentum":
        return c - c.shift(n)
    if name in ("stoch_k", "stoch_d"):
        ll, hh = l.rolling(n).min(), h.rolling(n).max()
        k = 100 * (c - ll) / (hh - ll).replace(0, np.nan)
        return k if name == "stoch_k" else k.rolling(3).mean()
    if name == "cci":
        tp = (h + l + c) / 3
        sma = tp.rolling(n).mean()
        mad = tp.rolling(n).apply(lambda x: np.abs(x - x.mean()).mean(), raw=True)
        return (tp - sma) / (0.015 * mad.replace(0, np.nan))
    if name == "atr":
        return _tr(df).rolling(n).mean()
    if name == "atr_pct":
        return _tr(df).rolling(n).mean() / c * 100
    if name == "stdev":
        return c.rolling(n).std()
    if name == "realized_vol":
        return _realized_vol(c, n)
    if name == "vol_percentile":
        look = int(_p(spec, "lookback", 252))
        rv = _realized_vol(c, n)
        return rv.rolling(look).apply(lambda x: (x[:-1] < x[-1]).mean() * 100, raw=True)
    if name in ("bb_upper", "bb_mid", "bb_lower"):
        mid, sd, mult = c.rolling(n).mean(), c.rolling(n).std(), float(_p(spec, "mult", 2.0))
        return {"bb_upper": mid + mult * sd, "bb_mid": mid, "bb_lower": mid - mult * sd}[name]
    if name == "range_pct":
        return (h - l) / c * 100
    if name == "volume":
        return v.astype(float)
    if name == "volume_sma":
        return v.rolling(n).mean()
    if name == "relative_volume":
        return v / v.rolling(n).mean()
    if name == "volume_change":
        return v.pct_change(fill_method=None) * 100
    if name == "obv":
        return (np.sign(c.diff()).fillna(0) * v).cumsum()
    if name == "rolling_high":
        return h.shift(1).rolling(n).max()
    if name == "rolling_low":
        return l.shift(1).rolling(n).min()
    if name == "gap_pct":
        return (o / c.shift(1) - 1) * 100
    if name == "dist_from_sma":
        return (c / c.rolling(n).mean() - 1) * 100
    if name == "zscore":
        return (c - c.rolling(n).mean()) / c.rolling(n).std().replace(0, np.nan)
    if name == "drawdown":
        return (c / c.rolling(n, min_periods=1).max() - 1) * 100

    if name in ("beta", "correlation", "alpha", "rel_strength"):
        if benchmark is None or len(benchmark) == 0:
            raise ValueError(f"Indicator '{name}' needs a benchmark but none was loaded.")
        b = benchmark["Close"].reindex(df.index)  # no forward fill: missing benchmark bars stay NaN
        ra, rb = c.pct_change(), b.pct_change()
        if name == "beta":
            return ra.rolling(n).cov(rb) / rb.rolling(n).var()
        if name == "correlation":
            return ra.rolling(n).corr(rb)
        if name == "alpha":
            beta = ra.rolling(n).cov(rb) / rb.rolling(n).var()
            return (ra.rolling(n).mean() - beta * rb.rolling(n).mean()) * TRADING_DAYS * 100
        return ((c / c.shift(n) - 1) - (b / b.shift(n) - 1)) * 100
    cdl = _compute_candle(df, name, params)
    if cdl is not None:
        return cdl
    return _more(df, name, params, benchmark)



def _linreg(c, n):
    """Rolling least-squares line: end value, slope, standard error."""
    x = np.arange(n, dtype=float)
    xm, sxx = x.mean(), ((x - x.mean()) ** 2).sum()
    def parts(a):
        b = ((x - xm) * (a - a.mean())).sum() / sxx
        return b, a.mean() + b * (n - 1 - xm)
    slope = c.rolling(n).apply(lambda a: parts(a)[0], raw=True)
    end = c.rolling(n).apply(lambda a: parts(a)[1], raw=True)
    se = c.rolling(n).apply(lambda a: np.sqrt(max(((a - (a.mean() + parts(a)[0] * (x - xm))) ** 2).sum() / max(n - 2, 1), 0)), raw=True)
    return end, slope, se


def _psar(df, step, max_step):
    h, l = df["High"].to_numpy(), df["Low"].to_numpy()
    out = np.full(len(h), np.nan)
    if len(h) < 2:
        return pd.Series(out, index=df.index)
    up, af, ep, sar = True, step, h[0], l[0]
    for i in range(1, len(h)):
        sar = sar + af * (ep - sar)
        if up:
            sar = min(sar, l[i - 1], l[i - 2] if i > 1 else l[i - 1])
            if l[i] < sar:
                up, sar, ep, af = False, ep, l[i], step
            elif h[i] > ep:
                ep, af = h[i], min(af + step, max_step)
        else:
            sar = max(sar, h[i - 1], h[i - 2] if i > 1 else h[i - 1])
            if h[i] > sar:
                up, sar, ep, af = True, ep, h[i], step
            elif l[i] < ep:
                ep, af = l[i], min(af + step, max_step)
        out[i] = sar
    return pd.Series(out, index=df.index)


def _zigzag(df, dev):
    """Last CONFIRMED pivot: fixed only when price has reversed by dev% from the running extreme."""
    h, l = df["High"].to_numpy(), df["Low"].to_numpy()
    out = np.full(len(h), np.nan)
    if len(h) == 0:
        return pd.Series(out, index=df.index)
    d = dev / 100.0
    direction, hi, lo, last = 0, h[0], l[0], np.nan
    for i in range(len(h)):
        if direction >= 0 and h[i] >= hi:
            hi = h[i]
        if direction <= 0 and l[i] <= lo:
            lo = l[i]
        if direction >= 0 and l[i] <= hi * (1 - d) and hi > 0:
            last, direction, lo = hi, -1, l[i]
        elif direction <= 0 and h[i] >= lo * (1 + d):
            last, direction, hi = lo, 1, h[i]
        out[i] = last
    return pd.Series(out, index=df.index)


def _swing_index(df, limit_pct):
    o, h, l, c = (df[k].to_numpy(dtype=float) for k in ("Open", "High", "Low", "Close"))
    T = np.maximum(c * limit_pct / 100.0, 1e-9)
    si = np.full(len(c), np.nan)
    for i in range(1, len(c)):
        a, b, cc = abs(h[i] - c[i - 1]), abs(l[i] - c[i - 1]), abs(h[i] - l[i])
        if a >= b and a >= cc:
            r = a - 0.5 * b + 0.25 * abs(c[i - 1] - o[i - 1])
        elif b >= a and b >= cc:
            r = b - 0.5 * a + 0.25 * abs(c[i - 1] - o[i - 1])
        else:
            r = cc + 0.25 * abs(c[i - 1] - o[i - 1])
        k = max(a, b)
        if r:
            si[i] = 50 * ((c[i] - c[i - 1]) + 0.5 * (c[i] - o[i]) + 0.25 * (c[i - 1] - o[i - 1])) / r * k / T[i]
    return pd.Series(si, index=df.index).cumsum()


def _pct_rank(x, n):
    return x.rolling(n).apply(lambda a: (a[:-1] < a[-1]).mean() * 100, raw=True)


def _more(df, name, params, benchmark):
    spec = {"params": params}
    c, o, h, l = df["Close"], df["Open"], df["High"], df["Low"]
    v = df["Volume"].astype(float) if "Volume" in df.columns else pd.Series(np.nan, index=df.index)
    n = int(_p(spec, "period", 20) or 20)
    ema = lambda s, k: s.ewm(span=int(k), adjust=False, min_periods=int(k)).mean()
    med, typ = (h + l) / 2, (h + l + c) / 3

    # ---- moving averages ----
    if name == "alma":
        off, sig = float(_p(spec, "offset", 0.85)), float(_p(spec, "sigma", 6.0))
        m = off * (n - 1)
        w = np.exp(-((np.arange(n) - m) ** 2) / (2 * (n / sig) ** 2)); w /= w.sum()
        return c.rolling(n).apply(lambda a: np.dot(a, w), raw=True)
    if name == "kama":
        f, sl = 2 / (int(_p(spec, "fast", 2)) + 1), 2 / (int(_p(spec, "slow", 30)) + 1)
        er = (c - c.shift(n)).abs() / c.diff().abs().rolling(n).sum().replace(0, np.nan)
        sc = ((er * (f - sl) + sl) ** 2).to_numpy(); cv = c.to_numpy()
        out = np.full(len(cv), np.nan)
        for i in range(len(cv)):
            if np.isnan(sc[i]):
                continue
            prev = cv[i - 1] if np.isnan(out[i - 1]) else out[i - 1]
            out[i] = prev + sc[i] * (cv[i] - prev)
        return pd.Series(out, index=df.index)
    if name == "smma":
        return _wilder(c, n)
    if name == "lsma":
        return _linreg(c, n)[0]
    if name == "hamming_ma":
        w = 0.54 - 0.46 * np.cos(2 * np.pi * np.arange(n) / max(n - 1, 1)); w = w + 1e-9; w /= w.sum()
        return c.rolling(n).apply(lambda a: np.dot(a, w), raw=True)
    if name == "ma_channel_upper":
        return h.rolling(n).mean()
    if name == "ma_channel_lower":
        return l.rolling(n).mean()
    if name in ("envelope_upper", "envelope_lower"):
        sgn = 1 if name.endswith("upper") else -1
        return c.rolling(n).mean() * (1 + sgn * float(_p(spec, "pct", 10.0)) / 100)
    if name in ("guppy_short", "guppy_long"):
        ks = (3, 5, 8, 10, 12, 15) if name == "guppy_short" else (30, 35, 40, 45, 50, 60)
        return pd.concat([ema(c, k) for k in ks], axis=1).mean(axis=1, skipna=False)
    if name in ("alligator_jaw", "alligator_teeth", "alligator_lips"):
        per, sh = {"alligator_jaw": (13, 8), "alligator_teeth": (8, 5), "alligator_lips": (5, 3)}[name]
        return _wilder(med, per).shift(sh)
    if name == "ichimoku_tenkan" or name == "ichimoku_kijun":
        return (h.rolling(n).max() + l.rolling(n).min()) / 2
    if name == "ichimoku_span_a":
        t, k, d = int(_p(spec, "tenkan", 9)), int(_p(spec, "kijun", 26)), int(_p(spec, "disp", 26))
        mid = lambda m: (h.rolling(m).max() + l.rolling(m).min()) / 2
        return ((mid(t) + mid(k)) / 2).shift(d)
    if name == "ichimoku_span_b":
        d = int(_p(spec, "disp", 26))
        return ((h.rolling(n).max() + l.rolling(n).min()) / 2).shift(d)
    if name == "psar":
        return _psar(df, float(_p(spec, "step", 0.02)), float(_p(spec, "max_step", 0.2)))
    if name == "aroon_osc":
        up = h.rolling(n + 1).apply(lambda a: 100.0 * np.argmax(a) / n, raw=True)
        dn = l.rolling(n + 1).apply(lambda a: 100.0 * np.argmin(a) / n, raw=True)
        return up - dn
    if name in ("vortex_plus", "vortex_minus"):
        vm = (h - l.shift(1)).abs() if name == "vortex_plus" else (l - h.shift(1)).abs()
        return vm.rolling(n).sum() / _tr(df).rolling(n).sum()
    if name == "trend_strength_index":
        t = pd.Series(np.arange(len(c), dtype=float), index=c.index)
        return c.rolling(n).corr(t)
    if name == "linreg_slope":
        return _linreg(c, n)[1]
    if name == "chop_zone":
        e = ema(c, n)
        rng = (h.rolling(n).max() - l.rolling(n).min()) / n
        return np.degrees(np.arctan((e - e.shift(1)) / rng.replace(0, np.nan)))
    if name == "choppiness_index":
        return 100 * np.log10(_tr(df).rolling(n).sum() / (h.rolling(n).max() - l.rolling(n).min()).replace(0, np.nan)) / np.log10(n)
    if name == "bbtrend":
        sh, lg, m = int(_p(spec, "short", 20)), int(_p(spec, "long", 50)), float(_p(spec, "mult", 2.0))
        bs, bl = c.rolling(sh), c.rolling(lg)
        su, sl_, sm = bs.mean() + m * bs.std(), bs.mean() - m * bs.std(), bs.mean()
        lu, ll = bl.mean() + m * bl.std(), bl.mean() - m * bl.std()
        return ((sl_ - ll).abs() - (su - lu).abs()) / sm * 100
    if name.startswith("pivot_"):
        H, L, C = h.shift(1).rolling(n).max(), l.shift(1).rolling(n).min(), c.shift(1)
        pp = (H + L + C) / 3
        return {"pivot_pp": pp, "pivot_r1": 2 * pp - L, "pivot_r2": pp + (H - L), "pivot_s1": 2 * pp - H, "pivot_s2": pp - (H - L)}[name]
    if name in ("high_52w", "low_52w", "dist_52w_high", "dist_52w_low"):
        hi, lo = h.rolling(n, min_periods=n).max(), l.rolling(n, min_periods=n).min()
        return {"high_52w": hi, "low_52w": lo, "dist_52w_high": (c / hi - 1) * 100, "dist_52w_low": (c / lo - 1) * 100}[name]
    if name == "fractal_high":     # high[t-2] is the highest of the 5 bars t-4..t, known only at bar t
        fr = (h.shift(2) == h.rolling(5).max()) & (h.shift(2) > h.shift(3)) & (h.shift(2) > h.shift(1))
        return h.shift(2).where(fr).ffill()
    if name == "fractal_low":
        fr = (l.shift(2) == l.rolling(5).min()) & (l.shift(2) < l.shift(3)) & (l.shift(2) < l.shift(1))
        return l.shift(2).where(fr).ffill()
    if name == "zigzag_pivot":
        return _zigzag(df, float(_p(spec, "dev_pct", 5.0)))
    if name == "median_price":
        return med
    if name == "typical_price":
        return typ
    if name in ("std_error", "std_error_band_upper", "std_error_band_lower"):
        end, _, se = _linreg(c, n)
        m = float(_p(spec, "mult", 2.0))
        return {"std_error": se, "std_error_band_upper": end + m * se, "std_error_band_lower": end - m * se}[name]

    # ---- momentum ----
    if name in ("awesome_osc", "accelerator_osc"):
        ao = med.rolling(int(_p(spec, "fast", 5))).mean() - med.rolling(int(_p(spec, "slow", 34))).mean()
        return ao if name == "awesome_osc" else ao - ao.rolling(5).mean()
    if name == "balance_of_power":
        return ((c - o) / (h - l).replace(0, np.nan)).rolling(n).mean()
    if name == "cmo":
        d = c.diff(); up, dn = d.clip(lower=0).rolling(n).sum(), (-d.clip(upper=0)).rolling(n).sum()
        return 100 * (up - dn) / (up + dn).replace(0, np.nan)
    if name == "connors_rsi":
        d = c.diff(); sgn = np.sign(d).fillna(0).to_numpy(); streak = np.zeros(len(c))
        for i in range(1, len(c)):
            streak[i] = (streak[i - 1] + sgn[i] if sgn[i] == np.sign(streak[i - 1]) or streak[i - 1] == 0 else sgn[i]) if sgn[i] != 0 else 0
        s_rsi = _rsi(pd.Series(streak, index=c.index), int(_p(spec, "streak", 2)))
        return (_rsi(c, int(_p(spec, "rsi", 3))) + s_rsi + _pct_rank(c.pct_change(fill_method=None), int(_p(spec, "rank", 100)))) / 3
    if name == "coppock":
        return _wma(c.pct_change(int(_p(spec, "long", 14)), fill_method=None) * 100 + c.pct_change(int(_p(spec, "short", 11)), fill_method=None) * 100, int(_p(spec, "wma", 10)))
    if name == "dpo":
        return c.shift(n // 2 + 1) - c.rolling(n).mean()
    if name in ("fisher", "fisher_signal"):
        mid = (h + l) / 2
        x = (2 * ((mid - mid.rolling(n).min()) / (mid.rolling(n).max() - mid.rolling(n).min()).replace(0, np.nan) - 0.5)).clip(-0.999, 0.999)
        xs = x.ewm(alpha=0.33, adjust=False).mean().clip(-0.999, 0.999)
        f = 0.5 * np.log((1 + xs) / (1 - xs))
        f = f.ewm(alpha=0.5, adjust=False).mean()
        return f if name == "fisher" else f.shift(1)
    if name == "price_osc":
        s_, l_ = ema(c, _p(spec, "fast", 12)), ema(c, _p(spec, "slow", 26))
        return (s_ - l_) / l_ * 100
    if name == "rank_corr":
        t = np.arange(n)
        rt = pd.Series(t).rank().to_numpy()
        def sp(a):
            r = pd.Series(a).rank().to_numpy()
            return np.corrcoef(r, rt)[0, 1]
        return c.rolling(n).apply(sp, raw=True)
    if name in ("rvgi", "rvgi_signal"):
        sw = lambda s: (s + 2 * s.shift(1) + 2 * s.shift(2) + s.shift(3)) / 6
        r = sw(c - o).rolling(n).sum() / sw(h - l).rolling(n).sum().replace(0, np.nan)
        return r if name == "rvgi" else sw(r)
    if name == "rvi":
        sd = c.rolling(int(_p(spec, "stdev", 10))).std()
        d = c.diff()
        up = sd.where(d > 0, 0.0).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
        dn = sd.where(d < 0, 0.0).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
        return 100 * up / (up + dn).replace(0, np.nan)
    if name in ("tsi", "smi_ergodic", "smi_ergodic_signal"):
        lg, sh = int(_p(spec, "long", 25)), int(_p(spec, "short", 13))
        d = c.diff()
        t = 100 * ema(ema(d, lg), sh) / ema(ema(d.abs(), lg), sh).replace(0, np.nan)
        if name == "smi_ergodic_signal":
            return ema(t, int(_p(spec, "signal", 5)))
        return t
    if name == "ultimate_osc":
        s_, m_, l_ = int(_p(spec, "short", 7)), int(_p(spec, "mid", 14)), int(_p(spec, "long", 28))
        pc = c.shift(1)
        bp = c - pd.concat([l, pc], axis=1).min(axis=1)
        tr = pd.concat([h, pc], axis=1).max(axis=1) - pd.concat([l, pc], axis=1).min(axis=1)
        avg = lambda k: bp.rolling(k).sum() / tr.rolling(k).sum().replace(0, np.nan)
        return 100 * (4 * avg(s_) + 2 * avg(m_) + avg(l_)) / 7

    # ---- volatility ----
    if name == "adr":
        return (h - l).rolling(n).mean()
    if name in ("bb_width", "bb_percent_b"):
        m = float(_p(spec, "mult", 2.0)); mid, sd = c.rolling(n).mean(), c.rolling(n).std()
        up, lo = mid + m * sd, mid - m * sd
        return (up - lo) / mid * 100 if name == "bb_width" else (c - lo) / (up - lo).replace(0, np.nan)
    lr = np.log(c / c.shift(1))
    if name in ("hist_vol", "vol_close_to_close"):
        return lr.rolling(n).std() * np.sqrt(TRADING_DAYS) * 100
    if name == "vol_zero_trend":
        return np.sqrt((lr ** 2).rolling(n).mean()) * np.sqrt(TRADING_DAYS) * 100
    if name == "vol_ohlc":
        gk = 0.5 * np.log(h / l) ** 2 - (2 * np.log(2) - 1) * np.log(c / o) ** 2
        return np.sqrt(gk.rolling(n).mean().clip(lower=0)) * np.sqrt(TRADING_DAYS) * 100
    if name == "mass_index":
        r = h - l; e1 = ema(r, 9); return (e1 / ema(e1, 9)).rolling(n).sum()

    # ---- volume ----
    clv = ((c - l) - (h - c)) / (h - l).replace(0, np.nan)
    if name in ("accum_dist", "chaikin_osc"):
        ad = (clv.fillna(0) * v).cumsum()
        return ad if name == "accum_dist" else ema(ad, _p(spec, "fast", 3)) - ema(ad, _p(spec, "slow", 10))
    if name == "ease_of_movement":
        mv = med.diff() / ((v / 10000.0) / (h - l).replace(0, np.nan)).replace(0, np.nan)
        return mv.rolling(n).mean()
    if name == "force_index":
        return ema(c.diff() * v, n if "period" in params else 13)
    if name in ("klinger", "klinger_signal"):
        trend = np.sign(typ.diff()).replace(0, np.nan).ffill().fillna(1)
        dm = h - l
        cm = dm.copy(); same = trend == trend.shift(1)
        cm = pd.Series(np.where(same, dm.rolling(2).sum() - dm, dm + dm.shift(1)), index=df.index)  # simplified cumulative measurement
        vf = v * trend * (2 * (dm / cm.replace(0, np.nan) - 1)).abs() * 100
        k = ema(vf, _p(spec, "fast", 34)) - ema(vf, _p(spec, "slow", 55))
        return k if name == "klinger" else ema(k, _p(spec, "signal", 13))
    if name == "net_volume":
        return v * np.sign(c.diff()).fillna(0)
    if name == "pvt":
        return (c.pct_change(fill_method=None).fillna(0) * v).cumsum()
    if name == "volume_osc":
        sl_ = v.rolling(int(_p(spec, "slow", 10))).mean()
        return (v.rolling(int(_p(spec, "fast", 5))).mean() - sl_) / sl_.replace(0, np.nan) * 100
    if name == "asi":
        return _swing_index(df, float(_p(spec, "limit_pct", 10.0)))

    # ---- benchmark ----
    if name in ("ratio_to_benchmark", "spread_to_benchmark"):
        if benchmark is None or len(benchmark) == 0:
            raise ValueError(f"Indicator '{name}' needs a benchmark but none was loaded.")
        b = benchmark["Close"].reindex(df.index)
        return c / b if name == "ratio_to_benchmark" else c - b
    raise ValueError(f"Unknown indicator '{name}'.")


def catalog_for_api():
    return [{"name": k, **v} for k, v in CATALOG.items()]
