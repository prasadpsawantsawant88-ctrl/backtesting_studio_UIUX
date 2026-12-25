// What a single-run report contains. Values are copied from the result shown on screen, not recalculated.
type Any = Record<string, any>;
export type Cell = string | number;
const stages: Any = { full: 'Exploratory', training: 'Training', validation: 'Validation', test: 'Final test' };
const day = (v: any) => (v ? String(v).slice(0, 10) : '');
const cell = (v: any): Cell => (v == null || (typeof v === 'number' && !Number.isFinite(v)) ? 'n/a' : v);
const pct = (v: any): Cell => (v == null ? 'n/a' : +(v * 100).toFixed(4));
export function about(result: Any, run: Any): [string, Cell][] {
  const o = run.overview, a = result.assumptions, m = result.data.meta;
  const simulated = m.synthetic || m.provider === 'synthetic_demo';
  return [
    ['Data', simulated ? 'Simulated (synthetic prices)' : cell(m.provider)],
    ['Run ID', result.id],
    ['Instrument', cell(o.instrument)],
    ['Strategy', cell(o.strategy)],
    ['Rules', cell(result.description)],
    ['Window', stages[run.label] ?? run.label],
    ['From', day(run.start)],
    ['To', day(run.end)],
    ['Price source', cell(m.provider)],
    ['Price convention', cell(m.price_convention)],
    ['Benchmark', cell(result.data.benchmark_meta?.symbol ?? 'None')],
    ['Signal timing', cell(a.signal_timing)],
    ['Fill timing', cell(a.fill_timing)],
    ['Commission per side (%)', pct(a.commission_rate_per_side)],
    ['Slippage per side (%)', pct(a.slippage_rate_per_side)],
    ['Starting capital (INR)', cell(o.starting_capital)],
    ['Final equity (INR)', cell(o.final_equity)],
    ['Net P&L (INR)', cell(o.net_pnl)],
    ['Total return (%)', cell(o.total_return_pct)],
    ['CAGR (%)', cell(o.cagr_pct)],
    ['Max drawdown (%)', cell(o.max_drawdown_pct)],
    ['Sharpe ratio', cell(o.sharpe)],
    ['Trades', cell(o.n_trades)],
    ['Buy and hold, same costs (%)', cell(o.buy_hold_return_executable_pct)],
    ...[...(result.strategy_warnings ?? []), ...(run.warnings ?? [])].map((w: string): [string, Cell] => ['Note', w]),
  ];
}
export function tradeTable(result: Any, run: Any): Cell[][] {
  const o = run.overview;
  const columns: [string, (t: Any) => any][] = [
    ['Instrument', () => o.instrument], ['Strategy', () => o.strategy], ['Window', () => stages[run.label] ?? run.label],
    ['Data', () => (result.data.meta.provider === 'synthetic_demo' ? 'Simulated' : result.data.meta.provider)],
    ['Trade', t => t.TradeNo], ['Side', t => t.Side], ['Status', t => t.Status],
    ['Entry date', t => day(t.EntryTime)], ['Entry price (INR)', t => t.EntryPrice],
    ['Exit date', t => day(t.ExitTime)], ['Exit price (INR)', t => t.ExitPrice],
    ['Quantity', t => t.Size], ['Position value (INR)', t => t.PositionValue],
    ['Gross P&L (INR)', t => t.GrossPnL], ['Fees (INR)', t => t.Fees], ['Slippage cost, already in prices (INR)', t => t.SlippageCost],
    ['Net P&L (INR)', t => t.NetPnL], ['Return (%)', t => t.ReturnPct], ['Duration', t => t.Duration],
    ['Entry reason', t => t.EntryWhy ?? t.EntrySignal], ['Exit reason', t => t.ExitWhy ?? t.ExitSignal],
  ];
  return [columns.map(c => c[0]), ...run.trades.map((t: Any) => columns.map(c => cell(c[1](t))))];
}
// Spreadsheet programs run text that starts like a formula.
export const safe = (v: Cell): Cell => (typeof v === 'string' && /^[=+@\-\t\r]/.test(v) ? "'" + v : v);
export const toCsv = (rows: Cell[][]) => rows.map(r => r.map(x => '"' + String(safe(x)).replaceAll('"', '""') + '"').join(',')).join('\r\n');
// The built-in PDF fonts only cover Latin-1.
export const latin1 = (v: Cell) => String(v).replaceAll('₹', 'INR ').replace(/[–—−]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\xFF]/g, '?');
