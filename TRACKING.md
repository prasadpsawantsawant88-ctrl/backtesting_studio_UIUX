# Top 100 scan and dashboard tracking

## Preview workflow

1. Open Top 100 scan. The bundled symbol list is a snapshot. The daily preview evaluates five long-only examples (both SMA crossover directions, EMA, RSI and MACD) and compatible saved indicator rules.
2. The bottom table shows entry matches on the scan date. A company can match several rules or none. The cap limits matches per company. The minimum trade count filters rankings only.
3. Save strategy from a matching row or its detail view. This copies the symbol and strategy configuration to browser storage and starts a simulated holding at the scan date. A historical scan therefore starts tracking from its historical signal. Saving does not create an order or indicate actual ownership.
4. On each dashboard visit, focus or new demo day, evaluate all bars after the position date. An exit stays visible until marked sold. The dashboard then watches for the next entry. Mark bought starts a new simulated holding. Stop tracking removes the card. Removing a result from history leaves the independent tracker intact.
5. Preview next exit or entry looks ahead up to 180 simulated bars. It changes neither the saved position nor the dashboard alert count.

## What the data means

A deterministic synthetic weekday series per symbol advances after 16:00 India time. This demo calendar ignores exchange holidays. Previous and latest closes drive the rule. The reverse SMA entry requires previous SMA 50 ≤ SMA 20 and current SMA 50 > SMA 20. The exit reverses the inequalities. The original SMA 20 over 50 strategy remains available.

CAGR, Sharpe, drawdown and report charts are separate static backtest examples. They are not estimates for the displayed security or the synthetic signal series. No real financial decision should use this preview. The preview skips unsupported rule types, including short rules and risk stops. Storage is local to the current browser and site. No background alerts are sent while the app is closed.

## Plan for the original Python application

1. Persist immutable versions of the exact definition, symbol, interval, evaluation settings, source run, selected performance window and saved date. Keep tracking records separate from strategy templates and run deletion. Offer watch-only and user-confirmed holding modes with entry date and price.
2. Refresh prices once per symbol and interval on launch. Check exchange timezone, holidays, completed bars, splits, adjustments, missing prices, benchmark and warm-up requirements. Label stale data and suppress fresh signals on stale or incomplete bars.
3. Share indicator and rule evaluation with the scanner and backtester. Replay every missed completed bar in order, respecting entry, exit, risk stops, fill timing and position state. Preserve both current conditions and the first unacknowledged signal with trigger values. Never infer a trade fill from an alert.
4. Show the latest verified timestamp and data source per card. Keep a dated event history and deduplicate by strategy version, symbol, bar and event. Make notifications opt-in only.
5. Verify both crossover directions, equality, missing sessions, no matches, split windows, multiple matches per stock, archived runs, reopening after several days and no duplicate alerts. Compare computed indicators and events with the original engine on identical inputs before enabling live tracking.
