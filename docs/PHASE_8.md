# Integration decision record · 26 December 2026

Baseline [UI 2e5811c](https://github.com/prasadpsawantsawant88-ctrl/backtesting_studio_UIUX/tree/2e5811c). Rollback branch `checkpoint/phase-7-preview`. Original [fb5ed09](https://github.com/prasadpsawantsawant88-ctrl/backtesting_studio/tree/fb5ed09) is a read-only upstream. This is a code audit. Original engine execution with the complete dependency set and full numerical equivalence remain open.

## Feature parity and priorities

| Area | Original source | Preview | Integration decision |
|---|---|---|---|
| Strategy builder, presets, custom rules | strategy_schema, strategy_presets, strategy_compiler, indicators | local drafts and smaller TypeScript rule set | P0 version the validated Python definition, restrict unsupported rules explicitly |
| Single run and windows | main → backtest_service → backtest_engine.run_window → metrics_service → database | lib/api.ts ticket and result select sample fixtures | P0 run on immutable price snapshots, store exact config and window |
| Batch, comparison and history | batch endpoints, jobs and SQLite summaries | browser tickets and comparisons | P1 attach same snapshot and assumptions to all selected runs, retain comparability warnings |
| Top 100 | universe_run_service._scan_company → load_history → validate_strategy → signal_service.scan_rows → queue long matches | bundled companies, simulated progress and results | P1 scan once per symbol, persist rejected and failed counts separately |
| Daily review and watchlist | batch signals check latest entries without holdings | Tracker, lib/signals and freshness, local watchlist | P0 separate rule state, crossing event, open position and acknowledgement |
| Portfolio | historical simulated trades do not establish ownership | one open lot per track, full exits, local corrections | P0 add independent fills and reconcile before enabling writes |
| Charts, exports, explanations | chart_service, report_service, export_service, trade_explainer | browser reports and sample charts | P1 derive charts and every format from selected run ID and window |
| Settings, account, help | local settings and server configuration | browser preferences and demo guidance | P0 auth and owner isolation before hosting. P2 document provider and evidence limits |

Preserve historical windows, benchmark selection, sizing, short rules, stop/target/trailing logic and candlestick explanations in the parity inventory. Only enable each after verification. A ticker on a replayed sample report proves nothing about that ticker.

## Calculation audit

- The compiler compares previous left <= right and current left > right for an upward cross, with the reverse for downward. Missing values mask comparisons. Report insufficient warm-up separately from false. Compare both operands before display rounding. Nested groups and trade-dependent conditions need separate fixtures.
- Original engine uses trade_on_close=False, exclusive orders, leverage margin and finalize_trades=True. Keep close T → next available open for ordinary market signals. Label forced final liquidation separately from actual rule exits. Verify overnight gaps, re-anchoring of pending brackets, same-bar stop and target ambiguity, trailing high/low ordering and unaffordable share sizes before accepting returns.
- signal_service._drop_unfinished relies on host date and include_today. Replace this in connected mode with a provider completeness check against an explicit NSE session calendar. A weekday timer cannot identify holidays.
- The scanner's active filter means long condition true on that bar. A crossover yesterday that remains above today is a different state. The cap can truncate matches before ranking. Report this and retain all match counts.
- Original cache keys include range and adjustment, but an open-ended request can read an old snapshot. Never use cache age as proof of the latest completed session. Store retrieval, effective date and revision. Do not credit dividends twice or value real holdings at adjusted historical trade prices.
- Recalculate CAGR from actual elapsed days and positive starting equity, drawdown from running peak, Sharpe from aligned excess returns with explicit annualisation. Reconcile with metrics_service and engine stats before exposing. Separate external flows from gains. Undefined ratios remain unavailable. Keep the minimum-trade warning, disclose number of candidates, use chronological holdout and freeze parameters before evaluation. A winner selected in sample is exploratory.
- Test future truncation on unchanged input revisions. Preserve pre-window warm-up. Compare against hand-calculated fixtures before porting additional indicators. No certification yet of costs, corporate actions, leverage or risk statistics.

## Data and infrastructure assessment

| Candidate | Decision and outstanding evidence |
|---|---|
| Owner-provided daily file | First local input. Require provenance, price basis and ordered unique dates. Owner must have usage rights. Calendar coverage, splits and historical revisions require separate evidence. |
| [NSE historical service](https://www.nseindia.com/market-data/eod-historical-data-subscription) and [tariff](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Download%20EOD%20data%20tariff.pdf) | Preferred candidate for an authorised feed. Verify contract for segment, daily delivery, historical depth, retention, corrections, corporate actions and private display. No subscription assumed. |
| [yfinance](https://ranaroussi.github.io/yfinance/index.html) | Original adapter. Personal research candidate only. No guaranteed delivery or confirmed hosted caching rights. Do not silently switch sources. |
| [Supabase](https://supabase.com/pricing) | Hosted candidate for auth and user records. Free DB 500 MB, inactivity pauses possible. Keep independent encrypted backups and test restores. Measure storage before uploading bulk bars. |
| [Vercel](https://vercel.com/docs/limits) | Retain static Next export. Queue scans outside request lifetimes. Run the first Python worker locally, no recurring service added. |

Incremental spend now ₹0. Hosted worker and data rights remain unpriced. No verified free point-in-time universe. Default label must be “current constituents tested historically”. To change it, join membership valid on each session using permanent security IDs, dated ticker aliases, delistings, mergers, suspensions and documented terminal proceeds. Unknown terminal values need coverage counts and sensitivity analysis. Never silently drop failures or assume recovery at the last quote.

## Target contract and data model (proposed unless implemented in service)

Next client → authenticated Python API → Postgres job queue → Python worker → versioned prices, evaluations and reports. Keep local imports separate. One worker suffices initially. Schedule after provider confirmation in Asia/Kolkata. Catch up missing sessions in order on login. Store failed symbols and retry only missing work. A stale feed blocks fresh signals.

- Identity from verified session. Owner-scoped tables require restrictive row policies, service keys stay server-side. Test two accounts, concurrent edits and expired sessions. No shared public API until then.
- UUID instruments, aliases and memberships with validity intervals. Unique bars by instrument, session, source, basis and revision. Separate corporate actions. Store immutable strategy versions, tracks, evaluation events, acknowledgements and run artifacts. Unique evaluation by owner, track, version, session and snapshot. Preserve what was shown alongside later revisions.
- Proposed /v1 collections for instruments, prices, strategies, tracks, signals, acknowledgements, fills, holdings, valuations, preferences, exports and jobs. GET by ID or cursor with whitelisted filters and stable ID tie-break. POST jobs with kind single, batch, scan or refresh, version IDs, universe, date range, assumptions and idempotency key. Return 202 with ID. GET status includes stage, total, completed, failed and revision. POST cancel or retry, reuse successful children. Downloads scoped to owner, run and window. ISO dates, UTC timestamps, INR decimals and percent points. Errors include code and field. 401/403 auth, 409 version conflict, 422 validation, 503 unavailable.
- Append fills with owner, instrument, sequence, side, quantity, gross price, fees and correction link. Allocate quantities to strategies without duplicating shares. Replay in a locked transaction and reject negative inventory. Keep lots. Proposed management average cost includes acquisition charges, subtract sale charges once. Verify FIFO separately. For 10 at 100 and 10 at 120, selling 5 at 130 leaves 15 costing 1650 on average and gross profit 100, versus FIFO profit 150. Obtain approval before changing existing reporting.

## Migration and release gates

1. Preserve demo and checkpoint. Export browser records with schema version and checksum. Never automatically promote demo fills, results or signals.
2. Dry-run import of explicitly selected definitions and independently confirmed real fills. Map aliases, flag duplicates and conflicts, reconcile counts, quantities and cash. Require confirmation before atomic import. Keep backup and import ID, verify rollback in isolation.
3. Extend local Python evaluation to validated rule groups, exchange sessions and independent numerical tests. Then introduce auth, price revisions, durable jobs, portfolio and UI adapters one workflow at a time.
4. Test restore, two-user isolation, idempotency, signal replay, actual report files, phone journeys and cost/load limits. Roll back frontend via checkpoint and restore data independently. Do not enable hosted real mode until data rights, accounting policy, storage and parity tests are settled.
