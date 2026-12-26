# Phase 7 final audit

Date: 26 December 2026. Scope: the UI/UX preview only. All prices are synthetic. The original repository was not changed.

## Executive summary

The preview handles its daily review loop end to end: scan, track, explain a signal, record a purchase and sale, and export results. The automated checks listed below pass. It is a front-end prototype: it has no real prices, no server and no accounts, so none of this shows how it behaves with real data.

## Completed in Phase 7

- 7.1 to 7.6: comparison checks, drawdown recovery, labelled exports, evidence notes, results views.
- 7.7: bad strategies are isolated, transaction order is enforced, removing an entry restores monitoring dates, damaged storage is preserved.
- 7.8: signal explanations, signal history, dashboard order, data freshness states, export identity.
- 7.9: accessibility, layout and navigation fixes below.

## Defects found and resolved

| Defect | Resolution |
| --- | --- |
| One unsupported saved rule could break Dashboard and Portfolio | Each strategy is evaluated separately |
| A purchase could be dated before the previous sale | Refused with the date in the message |
| Removing a mistaken purchase lost monitoring dates | Dates restored |
| Signals gave no values or crossover date | Condition-level explanation |
| Downloaded charts did not name the company | Header with company, strategy, window, capital, costs |
| Multiple-strategy export showed company as n/a | Filled from the bundled company list |
| Negative money shown as ₹-1,000 | Shown as −₹1,000 |
| Sort header without a name, page text outside landmarks, unlabelled navigation, missing headings, unfocusable settings block | Fixed |
| Settings overflowed at 320 px | Fixed |
| Scan and history dates used the browser's US format on some devices | en-IN format |
| No designed 404 page | Added |
| Batch strategy names broke mid-word on phones | Kept on one line |

No known critical defect remains open.

## Testing

### Tested

- TypeScript check, production build and the Node tests in `tests/`.
- axe-core (WCAG 2.0, 2.1 and 2.2 A and AA, plus best practice) on 29 routes and result tabs at 375 and 1366 px, light and dark: no violations.
- No horizontal overflow or console errors at 320, 375, 390, 430, 768, 1024, 1366, 1536 and 1920 px in light, and 320, 375, 768 and 1366 px in dark.
- Journeys through the interface at 375 and 1366 px: single backtest to library and rerun; scan, filter, sort, reload, track; purchase, rejected sale, corrected sale, profit and history; compare, open a result, return; export; reload; back and forward; missing result; unknown page; drawer and collapsed sidebar.
- Downloaded and opened: single-run PDF, XLSX, CSV zip, JSON and HTML; scan CSV and XLSX; batch PDF and XLSX.

Routes: Dashboard, Portfolio (all tabs reachable, history by URL), New backtest (single and multiple), Top 100 scan and results, legacy scan URL, Library, Builder, Run history, Results (eight tabs), Compare, Batch, Settings, Help, Account, Directions, 404.

### Partially tested

- Zoom at 125, 150 and 200 percent was approximated by narrower viewports (1093, 911 and 683 px), not browser zoom.
- Keyboard: focus visibility on the first 14 stops of the Dashboard and drawer focus return. Other pages were not walked by keyboard.
- Dialogs, dropdowns, tooltips, filters and empty states were exercised where a journey or test met them, not one by one.
- Screenshots were inspected by eye for a sample of pages and widths, not every combination.

### Not tested

- Screen readers, physical phones, Safari and Firefox.
- Two tabs writing at the same moment.
- Opening the workbooks in Microsoft Excel.
- The Vercel deployment. This session could not reach it.

## Data integrity

Totals are computed from recorded fills, before fees. One open position is allowed per strategy. Invalid or unreadable records are kept and excluded with a notice. Signals are suppressed if the data date is behind the expected close; synthetic data never is, so that path is covered by unit tests only.

## Simulated features

Prices, scans, backtest jobs and results (sample replays), the company list (bundled), watchlist and storage (this browser), and the fill of any order.

## Remaining limitations

- Signal history is recalculated, limited to 60 sessions plus pending exits, and omits stopped strategies.
- Exchange holidays are ignored.
- The downloaded chart needs internet access to load Bokeh.
- `/directions/` is an internal design comparison page, not linked from the app.

## Outstanding accounting decisions

Partial sales, repeat purchases, fees and taxes, and cost basis (see `LEDGER_PLAN.md`). Profit is currently counted per strategy.

## Recommended Phase 8 architecture

1. A server data layer that stores end-of-day bars with their source, retrieval time and adjustment basis. The existing `freshness()` check takes the newest bar date.
2. One rule engine shared by backtests and daily signals. The preview's TypeScript evaluator and the original Python engine can disagree; choose one before showing real signals.
3. An append-only log of signals as they were shown, and a fill-based ledger, both in a database with per-user access.
4. A scheduled job after market close that records success or failure for each symbol.

## Risks before integration

- Unadjusted splits and dividends would create false crossovers and wrong profit.
- Holidays, suspensions and late data need an exchange calendar.
- Data licensing for stored and displayed prices has not been checked.
- Browser storage has no backup; moving users' records to a server needs a tested import.
- Running many rules on many companies produces chance matches. The current warnings should stay.
