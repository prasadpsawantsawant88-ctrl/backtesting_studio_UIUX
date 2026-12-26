# Top 100 scan and dashboard tracking

## Preview workflow

1. Open Top 100 scan. The bundled symbol list is a snapshot. The daily preview evaluates five long-only examples (both SMA crossover directions, EMA, RSI and MACD) and compatible saved indicator rules.
2. The bottom table shows entry matches on the scan date. A company can match several rules or none. The cap limits matches per company. The minimum trade count filters rankings only.
3. **Save strategy** keeps the configuration and symbol in the strategy library. **Track strategy** monitors a matching symbol and rule on the dashboard. Either action can be used independently. Library entries with supported daily rules and a symbol also have a tracking shortcut.
4. **Mark as purchased** records a confirmed simulated fill. Enter the date, share count and price. Only this action creates a holding. Previously auto-tracked examples remain watch-only until confirmed. No historical fills are inferred.
5. The dashboard checks the latest entry rule for unowned opportunities and replays daily exit rules from the purchase date for holdings. The first unacknowledged exit remains visible even after a later reversal. A scenario preview looks ahead up to 180 synthetic bars without changing the saved record.
6. **Mark sold** closes the whole position. The strategy stays tracked. Portfolio shows holdings, closed positions and a transaction history. P&L uses synthetic closes for open positions, confirmed sale prices for closed positions and excludes fees and taxes. Partial sales, scaling in and broker sync are outside this preview.
7. Clearing research history leaves tracked strategies and recorded transactions intact. Browser storage is local to the site and browser profile. Use sample values only.

## What the data means

A deterministic synthetic weekday series per symbol advances after 16:00 India time. This demo calendar ignores exchange holidays. Previous and latest closes drive the rule. The reverse SMA entry requires previous SMA 50 ≤ SMA 20 and current SMA 50 > SMA 20. The exit reverses the inequalities. The original SMA 20 over 50 strategy remains available.

CAGR, Sharpe, drawdown and report charts are separate static backtest examples. They are not estimates for the displayed security or the synthetic signal series. No real financial decision should use this preview. The preview skips unsupported rule types, including short rules and risk stops. Storage is local to the current browser and site. No background alerts are sent while the app is closed.

## Plan for the original Python application

1. Persist immutable versions of the exact definition, symbol, interval, evaluation settings, source run, selected performance window and saved date. Keep tracking records separate from strategy templates and run deletion. Offer watch-only and user-confirmed holding modes with entry date and price.
2. Refresh prices once per symbol and interval on launch. Check exchange timezone, holidays, completed bars, splits, adjustments, missing prices, benchmark and warm-up requirements. Label stale data and suppress fresh signals on stale or incomplete bars.
3. Share indicator and rule evaluation with the scanner and backtester. Replay every missed completed bar in order, respecting entry, exit, risk stops, fill timing and position state. Preserve both current conditions and the first unacknowledged signal with trigger values. Never infer a trade fill from an alert.
4. Show the latest verified timestamp and data source per card. Keep a dated event history and deduplicate by strategy version, symbol, bar and event. Make notifications opt-in only.
5. Verify both crossover directions, equality, missing sessions, no matches, split windows, multiple matches per stock, archived runs, reopening after several days and no duplicate alerts. Compare computed indicators and events with the original engine on identical inputs before enabling live tracking.

## Records and history

- A purchase cannot be dated before the last sale of the same rules. Same-day re-entry is allowed. Weekend and future dates are refused.
- Removing the newest entry restores the monitoring dates that applied before it.
- Saved records that cannot be read stay in storage, are left out of totals and are reported on screen. A strategy that cannot be evaluated shows no signal and can be removed or sold.
- Signal history is recalculated from the saved rules each time. It is not a log of what was shown on a given day.
