# Backtesting Studio on Windows

1. Install Python 3.12 with the Python launcher and Node.js 22 or 24 with npm. Use a writable project folder.
2. Extract the full repository ZIP, then double-click **start.bat**. Internet is required for the first dependency installation. Allow several minutes for the initial build.
3. Keep the terminal open while using [the dashboard](http://127.0.0.1:8432/). Press Ctrl+C to stop. Double-click again to reopen. No cloud account or hosting is required.

Normal launches reuse the virtual environment and compiled dashboard. After source changes stop Studio and relaunch. If port 8432 is occupied, close that other process first. Keep this service on loopback.

## Local storage and recovery

The local dashboard stores demo records in `%LOCALAPPDATA%\BacktestingStudio\studio.sqlite3` outside the source folder. On macOS/Linux the default is `~/.local/share/BacktestingStudio/studio.sqlite3`. Use one Windows account per private workspace. Anyone with access to this local user or machine may be able to read it. The database and JSON backups are unencrypted.

On first start with an empty database, Studio offers to copy supported records from this browser at http://127.0.0.1:8432. It leaves the originals alone. Other origins such as Vercel cannot automatically transfer. The dashboard remains simulated. Your CSV review stays separate and in memory.

In Settings → Local database, download a demo backup before making changes or moving computers. Restore a trusted Studio JSON backup there and confirm replacement. Undo last restore swaps in the most recent recovery copy, including replacing subsequent edits. Each restore retains the prior workspace inside the database. Keep independent backups elsewhere in case of disk loss.

Wait for Saving to finish before shutting down. If another tab writes first, download your unsaved copy if needed, then reload and repeat your last change. Backups contain full workspace snapshots, not mergeable change sets.

## Frontend development

Use Node 22 or 24 and run `npm ci`, then `npm run dev`. Open [localhost](http://localhost:3000). Run `npm run lint` for TypeScript checks and `npm run build` for a static export in `out/`.

## Review the baseline

1. Open an existing run on the dashboard. Explore its eight tabs and download a report.
2. Choose an asset in New Backtest. Try one strategy, then a batch. The confirmation starts a simulated job.
3. Edit a strategy in the builder, save it and reopen it from the library. Compare two saved runs.
4. Start a Top 100 example, then filter the consolidated table. Try the mobile menu and dark theme.

## Scope

- The 119 presets, indicator catalogue, instruments and bundled company list come from the original project. The sample files contain four single-window runs and one split run generated with its synthetic provider for 2024–25.
- The browser adapter in `lib/api.ts` replays these examples. Changing a symbol, rule or period does not compute new returns. Indicator additions, validation, progress and the universe scan are illustrative. No live prices, signals or orders are requested.
- Sample PDF and spreadsheet exports are simplified. Native HTML charts load Bokeh from its CDN. The other charts use the bundled Plotly package.
- The standalone static preview uses browser storage. The Windows launcher uses SQLite for portfolio, watchlist, strategies, favourites, runs, batches, scans and comparisons. Layout preferences and drafts remain browser-specific.
- The older universe run URL forwards to the current universe page. The results grid is constrained to the viewport on narrow screens.

## Phase 2 navigation checks

- From the dashboard, choose a watchlist symbol. Search for a preset and choose **Review settings**. Edit a row, return to review, confirm and run.
- Leave setup midway and use **Continue** on the dashboard to resume the current draft in this tab.
- Open **Library** to search saved versions and presets. **Duplicate** opens a named copy in the builder. Save it there to keep the copy.
- In **Run history**, select two to six completed examples. **Compare selected** opens the comparison with those runs loaded.
- Open a result to reuse settings, edit its strategy or start a comparison with that run selected. On mobile, use the View selector to change result sections.
- The keyboard arrow keys, Home and End move between tabs. Escape closes the mobile menu.

## Navigation and draft recovery

Configuration, review and result sections support browser Back and Forward. Setup links with a draft ID refer to session storage in the current tab. Dashboard Continue restores the most recently active unfinished setup. Starting fresh uses the default strategy and clears the instrument in the new setup. Completed runs are available in Run history.

To verify recovery, select two strategies, refresh at review and confirm that both are still selected. Submit, refresh during progress, then reopen the batch from Run history. Compare two runs, refresh and open either result from the comparison table. Back to comparison should restore both selected IDs. Run and comparison URLs depend on the browser's locally stored examples.

## Top 100 tracking

[Tracking workflow, simulation limits and Python integration plan](TRACKING.md)

## End-of-day dashboard

The five main areas are Dashboard, Portfolio, Backtesting, Strategies and Research. Settings, Help and Account remain available below them. Select a daily match from Top 100 scan and try Save strategy, Track strategy and Mark as purchased independently. Only confirmed simulated fills affect portfolio totals. Earlier auto-tracked signals are watch-only pending review.

Research includes saved scans, single and batch history, and named-by-selection comparisons. Use Save comparison after comparing two or more runs. Comparisons link to local run IDs and need the underlying runs to remain in history.

## Three-step backtesting workspace

1. Choose Single strategy, Multiple strategies or Top 100 scan. The sidebar opens the same modes.
2. Select a symbol, search the strategy list, set capital and dates, then check the live summary. Advanced settings contain costs, sizing and data controls. Scan mode uses its own company limits and strategy sources.
3. Review and run. From an individual result use Edit and rerun, Compare this run, Save strategy or Track strategy. Tracking is available for supported daily rules. New batch results include Edit and rerun batch. Older batches lack the original selections, so their individual results are still available for reuse.

The scan setup and unfinished drafts are stored in the current tab. Changes to inputs affect the preview configuration. Returns and charts continue to use synthetic examples.

### Phase 2E — Top 100 matches

Search by company or ticker and filter by rule or performance. A drawdown limit of 15 admits declines of up to 15% in magnitude. CSV and Excel follow the visible order. Full scan rankings have a separate minimum trade count.

Select two to six matches across filters and open Compare selected. Back to scan restores the scan's own selections and filters in the same tab. Saving adds a strategy to the library. Tracking adds it to the dashboard. Both leave positions unchanged.

Only the entry checks use generated daily prices. Performance figures reuse sample backtests across companies and cannot validate the matches.

### Phase 2F — Individual results

The four overview metrics open the corresponding analysis. Switch between account value and loss from peak, then expand a trade to inspect fills and signals. Full table and downloads remain available. Trade downloads include the entire selected window. Split examples open on validation to align with the scanner. The replay label identifies the source instrument and strategy for the sample data.

### Phase 2G — Strategy builder

Choose paired rules and select Replace long rules, or edit each condition independently. The last replacement can be undone. The review panel follows edits and links back to each group. Saving creates a library version in this browser. Tracking is separate.

For supported daily rules with a symbol, the two simulated closes use the same indicator evaluator as the dashboard. The separate chart replays a sample. The builder checks rule structure and key parameters only.

### Phase 2H — Strategy library

Search saved versions by symbol, name or rule. Favourites stay in this browser. Filters and up to three comparison selections are kept in the tab until the latest saved version changes. Select versions across filters to compare their rules, risk limits and sizing. When every selection has a distinct available source run, Compare original runs opens the performance comparison.

Tracking follows daily signals without recording a fill. Deleting an original run leaves the saved definition and any sample metrics intact. The Presets view contains the editable starter catalogue.

### Phase 2I — After-market review and portfolio

The dashboard queues rule signals by simulated close, with unresolved exits first. Mark reviewed acknowledges a signal for that close in the workspace. Undo review restores it. Neither changes quantities. Entries are evaluated on the latest simulated bar. The first exit after a recorded purchase remains visible until a sale is recorded and requires fresh review at each subsequent close.

Portfolio totals use manual demo fills and simulated closes before fees. Search narrows the list while totals cover all positions. Each strategy is accounted for separately. The weekday clock switches at 16:00 IST and does not model exchange holidays.

## NSE price history on the local dashboard

After updating the project, close the old launcher and run start.bat again with internet available. Expand **NSE price history · local research** above the simulated dashboard. Enter an NSE equity ticker such as RELIANCE or M&M. The optional .NS suffix is accepted. Select two different SMA periods between 2 and 500.

- **Download or refresh** requests up to ten years on first use. Subsequent requests recheck 30 calendar days before the last saved observation through yesterday in India. An overlapping price adjustment or a new dividend or split triggers a full equity refresh. The processed count includes overlap.
- **Read cache** uses SQLite only. Rerun with other periods offline. The symbol field suggests saved tickers. Check the displayed observation date and retrieval time.
- **Recheck full history** requests another ten-year window for the stock and NIFTY reference. Use for older corrections or suspected gaps. Prior rows outside that window are retained.

Source is Yahoo Finance via [yfinance](https://ranaroussi.github.io/yfinance/), for personal historical research subject to the provider's terms. No automatic requests for watchlist holdings. No guarantee of complete sessions, availability or corporate action accuracy. The current Indian date is excluded even after market close. The reference uses observed ^NSEI dates, not an official exchange calendar. Sessions missing in both feeds may escape detection. The current ticker is not a point-in-time universe.

The panel displays provider close and adjusted close separately. Only adjusted closes feed the historical SMA comparison. The first period crossing above the second marks entry and crossing below marks exit. A relationship remaining true is not a new event. These dates do not represent actual trades. Review warnings for zero volume, missing dates and large adjusted moves. A recent issue in the evaluation window or a reference end-date mismatch suppresses the comparison. No prices are interpolated.

The local database holds Yahoo OHLC, adjusted close, volume, dividends and split values separately from demo records. The demo JSON backup excludes this rebuildable cache. No prices are committed to the repository. Refreshes replace overlapping values without a revision archive. For a full local backup, stop Studio and copy studio.sqlite3 to a private location. The existing backtest, Top 100 and portfolio screens still use sample data.
