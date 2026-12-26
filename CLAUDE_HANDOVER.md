# Claude Development Handover

## Starting Commit
70df33e0b4f1527575d264d7ae88b3566898b69e

## Completed Micro-phases
- 3E.1 Navigation consistency
- 3E.2 Page consistency
- 3E.3 Table readability
- 3E.4 User feedback
- None for Phase 3E.

## Files Modified
- components/Shell.tsx
- components/Icons.tsx
- app/globals.css
- app/{account,batch,compare,help,results,saved,settings}/page.tsx
- components/{ui,DataTable,Plot}.tsx, components/results/{StatsTab,TradesTab}.tsx, app/{library,universe}/page.tsx
- app/{page,builder/page,compare/page,new/page}.tsx, components/Tracker.tsx
- app/{batch,saved}/page.tsx (3E.5 also touched files above)

## Changes Made
- Unique icons for Portfolio, Multiple strategies and Top 100 scan; menu icon for the mobile and sidebar toggles.
- Labels: "Builder" to "Strategy builder", "Comparisons" to "Compare runs".
- Even 8 px side margins on nav items; dividers between groups when collapsed.
- Toggle has a 40 px target, state-specific label, tooltip and aria-expanded.
- Removed the unused hamburger-line CSS rule.
- 3E.2: one-line description under each page title; header "New backtest" is secondary on builder, compare, Top 100, batch and library; page padding unified to p-4 lg:p-6; results heading uses section size.
- 3E.3: shared .data-table header contrast and row hover; chart data tables right-align value columns; new StatusBadge for run, batch, scan and trade status. Sorting and filtering unchanged.
- 3E.4: shared Loading component; better empty states; missing results empty-state icon fixed; visible reasons under disabled run, save and compare buttons (run reason now matches the actual blocker); clearer delete, untrack and save messages.
- 3E.5: consistent terms (Backtest results, Run history, Top 100 scan, strategy builder); "Previous" pager label; larger help-tooltip hit area; named "Open" links; wrapping fix for scan metrics on phones.
- 3F: pager controls stay on one row below 640 px; recent backtests use two lines on phones with full names and symbols; /batch highlights Multiple strategies.

## Design Decisions
- Kept the existing active state (accent bar, tinted fill, heavier weight), palette and routes.

## Validation Performed
- 3F: `npm run lint` and `npm run build` pass.
- Headless Chromium at 375 and 1366 px, light and dark: dashboard, run history and batch route; no page overflow or page errors; batch highlight also checked collapsed.

## Known Issues
- Pager checked with a single page only (4 sample rows); page changes not exercised.
- Batch route checked without a saved batch (highlight only).
- Not checked on a physical phone or on the Vercel deployment.

## Pending Tasks
- 3E.5 Minor usability (completed, reviewed by Codex at 45bf844)
- 3F Final UI/UX cleanup

## Phase 4.1 Audit (review only, at 218a867)
1. High: low-trade results look credible (100% win rate on 1 trade; 5-trade minimum applies only to rankings).
2. High: no quick route to latest matches. Addressed in 4.2.
3. High: match list too long to compare (about 9,000 px at 375 px).
4. Medium: current signal and sample history not clearly separated.
5. Medium: Save and Track buttons look equivalent.
Minor: progress shows 100/100 while still "Backtesting"; some content touches card edges.
Keep: preserved sort on return, Back to scan, dashboard indicator values, no-purchase wording, filters, compare, exports.

## Phase 4.2 Quick access to latest scan
- app/universe/page.tsx: "Latest scan" summary above configuration (date, status, companies, backtests, matches, View matches); newer running scan shown separately; first-use and zero-match states.
- Validation: lint and build pass. Headless Chromium, 375 and 1366 px, light and dark: empty, first run, completed, running with previous, zero matches, View matches navigation.
- Limits: zero-match state simulated by editing stored counts; preview reports all companies done while a scan is "running"; counts come from the saved scan, so deleting runs later does not change them.

## Phase 4.3A Low-sample warning
- app/universe/page.tsx: amber "Low sample" badge and tooltip beside trade counts 0-4; missing counts show no badge. No filtering or calculation changes.
- Validation: type-check only; not checked in a browser.

## Phase 4.3B Minimum trades
- Updated the existing match filter in app/universe/page.tsx. Blank and zero disable it. Positive minimums exclude missing counts. Ranking rules are unchanged.
- Type-check and production build passed. Local Chromium at 375 px light and 1366 px dark with synthetic matches covered blank, 0, 1, 5, 10, empty results, invalid input, company search, sort, Back to scan, reset and the low-sample badge. No missing counts in the fixture.

## Phase 4.4 Compact scan matches
- app/universe/page.tsx keeps four metrics visible and shows the sort value when sorting by win rate or profit factor. Details & actions expands the entry rule, additional metrics, save and track controls. Low sample warnings remain visible.
- Local type-check, production build and Chromium checks passed at 375 and 1366 px in both themes. Covered filters, sorting, comparison selection, tooltips, expanding rows and returning from a result. Also tested saving and tracking on desktop. For 25 synthetic matches, the mobile row heights totalled 3,600 px, down from 7,760 px.

## Phase 4.5 Signal dates and sample backtests
- Each match shows the simulated entry date separately from the historical sample period and metrics. Expanded details label the matched rule and additional sample metrics. Undated archived results have no entry claim.
- Production build passed. Local Chromium at 375 and 1366 px in light and dark checked dates, filters, comparison selection, sorting and result navigation. Desktop also covered saving, tracking and a simulated archive without a signal date.

## Phase 4.6 Dashboard tracking and library saving
- components/Tracker.tsx and app/universe/page.tsx distinguish primary Track on dashboard from Save to library. Each action explains its effect and becomes a destination link after success. The shared controls also appear on backtest results.
- Production build passed. Local Chromium checked scan actions at 375 and 1366 px in light and dark. Desktop checks confirmed saving alone leaves the dashboard empty, tracking works independently, destination links work, and no purchase appears in Portfolio.

## Typography
- The sidebar name and page titles use fixed Breath Demo artwork for personal use. Inter supplies digits and remains the interface font. No TTF is bundled. New titles fall back to text.
- Production build and local Chromium layout checks passed on six routes at 375 px dark and 1366 px light.

## Phase 4.7 Scan progress and completion
- app/universe/page.tsx now shows a preparation state without precomputed final counts. The completed summary reports checked companies, successful backtests, matches and any failures. Jump to matches has a target. Cancelled scans retain Resume.
- Production build and local Chromium checks passed for preparation, cancellation, resume, a previous completed scan alongside a newer run, jump navigation and simulated zero matches. Filters, selection, saving and tracking also passed. No live data or changes to the preview adapter. Failed-item retry was not exercised.

## Phase 4.8 Visual and workflow audit
- Removed the extra page border. Added responsive gutters and separated scan cards, a wider sidebar, aligned result panels, readable table headers, adjusted form and chart typography, and compact mobile breakdowns. Comparison legends include symbols and the table prioritises returns. A missing batch ID now leads to setup.
- Production build and indicator tests passed. Checked 14 main views at 375 px and desktop in each theme and all eight results tabs in mobile light and collapsed desktop dark. The design archive and legacy redirect received smoke checks only.
- Tested scan cancellation, resume, simulated zero matches, filters, two-run comparison, detailed results and back navigation, library saving, tracking, portfolio isolation, two-page history and single and multiple backtests. Local Chromium with synthetic data. No physical-device or failed-item retry validation. Wide tables and the monthly heatmap scroll inside their panels.

## Phase 5.1 Earlier signals and repeat matches
- Problem: a watch-only entry signal showed only on the day it fired; a level rule that stayed true read as a new trigger every day.
- Dashboard now lists uncleared false-to-true events from the last 60 simulated sessions (after tracking began), with close then and latest, reversal date, Clear, Clear all and Undo. Holdings keep their existing pending-exit behaviour.
- Repeat matches say "true since". Cards show "Monitored since" and explain an exit match when nothing is held. Rule evaluation is unchanged.
- Storage: optional `acked` and `seenDay` on each Watch in preview.portfolio.v2; existing entries need no migration. Events clear only on request, so revisits do not reset them.
- Files: lib/signals.ts, lib/portfolio.ts, components/Tracker.tsx, tests/signals.mjs.
- Validation: lint, signal tests (new event assertions) and build pass. Headless Chromium with seeded data at 375 and 1366 px, light and dark: no overflow or errors; clear, undo, reload and review checked at 375 light.
- Limits: reviews made before this change are remembered only for the latest one; events older than 60 sessions are not shown; no physical-device or Vercel check.

## Phase 5.2 Compact tracked cards on phones
- components/Tracker.tsx: indicator table, other rule, sample metrics and monitoring date sit in "values and rules"; collapsed below 640 px with latest values in the summary, expanded on wider screens. "See indicators" and #holding- links open it.
- Validation: lint and build pass. Headless Chromium, 375 and 1366 px, light and dark, seeded watch-only cards: no overflow or errors; keyboard, See indicators and direct link open the detail. Five cards: about 3,060 px to 1,960 px at 375 px.
- Limits: not checked with a recorded holding or with open state across a resize; no physical device.

## Phase 5.3 Holding journey
- Fill form shows total and, for sales, realised gain or loss before fees; a toast confirms the record.
- A held card says when the entry rule matched again after the pending exit (snapshot.reentry). Signal rules unchanged.
- Library explains why tracking is unavailable for unsupported rules that have an instrument.
- Validation: lint, signal tests and build pass. Chromium at 375 px: record purchase, pending exit, review, reload, sale, portfolio totals (10 shares 100 to 115 = 150 realised); zero price and pre-purchase sale date rejected. Reversal note and sale summary checked at 375 light and 1366 dark.
- Limits: unsupported-rule message not exercised in a browser; partial sales, fees and corrections are unsupported (Phase 6). Missing-data and stale states cannot occur with the synthetic series.

## Phase 6.1 Correct a mistaken fill
- Accounting decision (user, 2026-12-24): profit stays calculated per strategy. No FIFO or average-cost figure. No existing figures change.
- Transaction history can remove the newest entry of a strategy, after a confirmation, so it can be recorded again. Removing a sale reopens the position; removing a purchase deletes it. Removals are listed under "Removed entries".
- Storage: optional `removed` on the portfolio book and `id` on closed records in preview.portfolio.v2; no migration.
- Files: lib/portfolio.ts, components/Tracker.tsx.
- Validation: lint, signal tests and build pass. Headless Chromium at 375 px light and 1366 px dark: cancel keeps the position; purchase and sale removal in order; no overflow or errors.
- Limits: sales recorded before this change are matched by instrument and strategy name (not exercised); behaviour after untracking a strategy not tested; no partial sales, multiple purchases per strategy or fees; no physical-device or Vercel check.

## Phase 6.2 Breakdown by strategy and company
- Portfolio has a Breakdown tab: invested, current value, open and realised profit, and share of current holding value, grouped by strategy name or by company. Each line links to the tracked strategy, and to its backtest when one exists. No return rate is calculated across cash flows.
- Grouping by strategy uses the name, so two rule sets with the same name appear together; each line keeps its own profit.
- Files: lib/exposure.ts, components/Exposure.tsx, components/Tracker.tsx, tests/exposure.mjs (`node --experimental-strip-types tests/exposure.mjs`).
- Validation: exposure tests, lint and build pass. Headless Chromium, 375 px light and 1366 px dark with seeded data: no overflow or page errors; grouping, search, no-match reset and the strategy link work.
- Limits: the Backtest link was not exercised (seeded rows had no matching run); no physical-device or Vercel check.

## Phase 6.3 Transaction history filters
- History filters by entry type (all, buys, sells) and From/To date, together with the existing search. Shows the matching count, a reset, and a message when From is after To.
- Each entry links to its tracked strategy, or says "No longer tracked".
- File: components/Tracker.tsx.
- Validation: lint and build pass. Headless Chromium, 375 px light and 1366 px dark with seeded data: filters, reset, strategy link, no overflow or page errors.
- Limits: date fields use the browser's own format; no physical-device or Vercel check. Removal from a filtered list was not re-exercised.

## Phase 7.1 Check before comparing
- Compare shows where rows differ in company, period, test stage, starting capital or charges, and lists rows with fewer than 5 trades. Missing values read "not recorded".
- Runs sharing a strategy and company are numbered by age in the run picker, table and curves. Window column uses the same stage names as Results.
- Files: lib/comparability.ts, app/compare/page.tsx, lib/api.ts (preview compare rows now carry commission and slippage rates), tests/comparability.mjs (`node --experimental-strip-types tests/comparability.mjs`).
- Validation: comparability tests, lint and build pass. Headless Chromium, 375 px light and 1366 px dark: different companies, a split run with a long name, a repeated run, open a result and return; no overflow or page errors.
- Limits: differing capital and charges are covered by tests only, since preview samples share them; six selected runs, different currencies, adjusted-price settings and benchmarks not checked; no physical-device or Vercel check.

## Phase 7.2 Drawdown recovery
- Results overview shows the recovery time of the deepest drawdown; the Drawdowns view adds recovery time, longest time below peak and a recovery column. Calendar days, from stored episodes.
- Fixed: the drawdown chart and tables showed losses as positive numbers. Removed the chart's overlay box, which stretched the date axis on phones. Peak dates no longer wrap.
- Files: lib/drawdown.ts, components/results/DrawdownTab.tsx, Overview.tsx, EquityTab.tsx, tests/drawdown.mjs.
- Validation: all tests in tests/, lint and build pass. Headless Chromium, 375 px light and 1366 px dark on three sample runs: no overflow or page errors.
- Limits: a run with no drawdown is covered by the unit test only; no physical-device or Vercel check.

## Phase 7.3 Labelled single-run reports
- PDF, Excel and CSV from a result now state the data type, instrument, strategy, rules, window, dates, price source and convention, benchmark, execution assumptions, charges, headline figures and notes. Trade rows carry instrument, strategy, window, units and reasons. CSV zip holds about.csv and trades.csv. Values are copied unrounded from the result.
- A missing interactive chart now reports an error instead of downloading the error page.
- Files: lib/reportRows.ts, lib/exports.ts, tests/report.mjs.
- Validation: report tests, lint and build pass. Headless Chromium downloaded PDF, XLSX, CSV zip, JSON and HTML for example-0 and both trade-history buttons; net P&L in the CSV trade rows sums to the reported figure, and the PDF text and XLSX cells were read back.
- Limits: universe and batch exports unchanged and not checked; split-run and zero-trade downloads not exercised in the browser; HTML chart contents not compared; files not opened in Excel.

## Phase 7.4 Labelled scan and batch exports
- Scan CSV/Excel and batch PDF/Excel now open with the export type, run ID, filters, row count and a simulated-data note, then one row per run with instrument, window, dates, figures, units and charges.
- Batch downloads now follow the window, type and show filters on screen (previously ignored). Scan downloads keep the shown matches and order.
- Files: lib/reportRows.ts, lib/exports.ts, lib/api.ts, app/batch/page.tsx, tests/report.mjs.
- Validation: tests, lint and build pass. Headless Chromium, 375 px light and 1366 px dark: batch Excel and PDF, scan CSV and Excel, a filtered scan export; no overflow or page errors.
- Limits: batch row order chosen by clicking table headings is not carried into files; PDF rows are plain text, not a table; files not opened in Excel.

## Phase 7.5 Evidence notes
- Results state whether returns include dividends and share splits (none for test data; otherwise the recorded price convention). Scan setup and matches note the current-list survivorship gap and the chance of lucky matches. Report and scan exports carry the same notes.
- Files: lib/evidence.ts, components/results/ResultsView.tsx, app/universe/page.tsx, lib/exports.ts, tests/evidence.mjs.
- Validation: all tests, lint and build pass. Headless Chromium, 375 px light and 1366 px dark: notes shown, report export carries the line, no overflow or page errors.
- Limits: the real-data wording is covered by a unit test only; no physical-device or Vercel check.

## Phase 7.6 Results views review
- Reviewed all eight views at 375 px. Overview no longer repeats drawdown, win rate, profit factor and buy-and-hold. The donut is replaced by steps from trades to net result; slippage is noted as already in fill prices instead of counted again. Returns view labels its winner/loser totals "after costs". Strategy view shows settings as words and data quality stacks on phones.
- Files: components/results/{Overview,PerformanceTab,DefinitionTab}.tsx, components/DataQuality.tsx, lib/analytics.ts, tests/breakdown.mjs.
- Validation: all tests, lint and build pass. Headless Chromium captured all eight views at 375 and 1366 px (light): no overflow or page errors; changed views inspected.
- Limits: dark mode not re-checked for these changes; Long/Short filter not exercised; no physical-device or Vercel check.

## Phase 7.7 Reliability and data integrity
- One unreadable strategy no longer crashes Dashboard or Portfolio: it gets an "Unable to evaluate" card with the reason, no signal, and recovery (sell, stop tracking, or remove an unreadable purchase). app/error.tsx is the last resort.
- Storage: incomplete records are set aside and written back unchanged; unreadable portfolio text is never overwritten without a copy. Damaged preview lists are copied to `preview.<name>.unreadable`.
- Chronology: a purchase cannot be dated before the last sale of the same rules; a sale cannot precede its purchase. Same-day sell then buy is allowed (end-of-day records carry no time). Older overlapping records are reported, not changed. Entering a complete earlier round trip after a later one is not supported.
- Dates: `trackedSince` is fixed at tracking; `position.before` restores monitoring state when a purchase is removed. Older purchases without it restart from the last sale, or today.
- Accounting reviewed: added Total P&L; a holding without a price is left out of value, never zero. Ledger options are in LEDGER_PLAN.md.
- Files: lib/ledger.ts (new), lib/portfolio.ts, lib/signals.ts, lib/api.ts, components/Tracker.tsx, app/error.tsx, app/library/page.tsx, tests/ledger.mjs; tsconfig allowImportingTsExtensions so Node can run the tests.
- Validation: all tests, lint, build; headless Chromium 375 light and 1366 dark reproducing the audit cases.
- Limits: two tabs writing at the same instant is not locked; no Vercel or physical-device check.

## Phase 7.8 Signal understanding and exports
- Cards explain the deciding condition in one sentence; details show each condition, its previous and latest values, threshold, operator, AND/OR outcome and last crossover date (`lib/signals.ts` `explain`, `components/SignalExplain.tsx`).
- Portfolio has a Signal history tab (`history()`), recalculated from saved rules from the tracking date, up to 60 sessions, plus any pending exit. It is not a stored log, and stopped strategies are absent.
- Dashboard opens with counts for exits, new entries, missed, unchanged and unevaluated, then holdings value and saved/tracked/held/closed counts.
- `lib/freshness.ts` suppresses signals for stale or missing data. The preview's synthetic bars are never stale; a real feed must pass its newest bar date. Old scans carry a warning.
- Exports carry application, company, date (IST), rules, costs and a research-only notice. The chart HTML still needs internet access for the Bokeh library.

## Phase 7.9 Application audit
- See `PHASE_7_FINAL_AUDIT.md` for what was tested, partly tested and not tested.
- Added `app/not-found.tsx`; money uses `money()` for negatives.

## Recommended Next Step
Phase 8 audit completed against fb5ed09. Read docs/PHASE_8.md for scope, parity gaps and release gates. Next is an isolated Python daily evaluation with manual input. No production data source has been approved.

## Phase 9.1 local foundation

Python service lives in service/. Follow service/README.md. The original compiler evaluates historical SMA pairs in isolation. Six API tests and local Chromium smoke checks (320, 375 dark, 1366) passed. Frontend type check, eight test files and static build passed. Real feed, hosted auth, database, full engine, persistent signal snapshots, connected dashboard, validation and production deployment remain open. Never substitute browser demo records for confirmed holdings. Next validate data rights and session coverage, then establish owner-isolated storage. See docs/PHASE_8.md.

## Local Windows direction supersedes hosted rollout

The user runs start.bat on their own PC. No deployment, hosted login or Supabase required. launch.py builds the dashboard on first use and serves it with service/local.py at http://127.0.0.1:8432/. The historical review is under /review/. Linux Chromium smoke checks covered the dashboard, CSV example, file upload, validation, return navigation and existing-server detection. Windows cmd and fresh Windows package installs remain untested. Next prefer local SQLite and exportable backups with explicit migration. Keep demo and actual records separate.

## Phase 9.2 local SQLite

The Windows origin uses service/storage.py via lib/workspace.ts and LocalWorkspace. Bootstrap before AppProvider. Revision checks reject stale writes. Settings exports demo JSON and supports replacement with recovery. Static hosting keeps its own browser records. Tests use temporary databases. Run python -m unittest service.test_storage service.test_review. Imported files are in memory only. Next address licensed historical data, session coverage and distinct production tables before using real holdings. Never promote demo records.

## Phase 9.3 local historical prices

service/market.py and components/MarketHistory.tsx provide manual NSE daily history and cache-only SMA review. Run python -m unittest service.test_market service.test_storage service.test_review. Tested a ten-year RELIANCE.NS request, overlapping refresh and browser cache recovery after restart at 320px. Only the dedicated historical panel uses downloaded prices. Next 9.4 needs an authoritative session calendar, provider finality checks, revision handling and missed-session catch-up before enabling same-day alerts. Do not promote demo records.
