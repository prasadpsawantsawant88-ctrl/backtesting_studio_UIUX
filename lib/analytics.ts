// Client-side groupings of the stored result (no new simulation, no separate equity series).
import type { Run, Trade } from './types';

export const EXIT_LABELS: Record<string, string> = {
  exit_rule: 'Exit rule', stop_loss: 'Stop-loss', trailing_stop: 'Trailing stop', take_profit: 'Take-profit', max_holding_bars: 'Holding limit', open_at_end_closed_by_engine: 'End of test',
};
export const EXIT_ORDER = ['exit_rule', 'stop_loss', 'trailing_stop', 'take_profit', 'max_holding_bars', 'open_at_end_closed_by_engine'];

export function days(d: string): number {
  const m = /^(\d+) days?(?: (\d+):(\d+):(\d+))?/.exec(d); if (!m) return 0;
  return +m[1] + (+(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0)) / 86400;
}
export const isOpen = (t: Trade) => t.Status.startsWith('Open');

export function exitBreakdown(trades: Trade[]) {
  return EXIT_ORDER.map(k => {
    const ts = trades.filter(t => t.ExitSignal === k);
    return { key: k, label: EXIT_LABELS[k], count: ts.length, net: ts.reduce((s, t) => s + t.NetPnL, 0), avgDays: ts.length ? ts.reduce((s, t) => s + days(t.Duration), 0) / ts.length : null };
  }).filter(r => r.count > 0);
}
export function pnlBreakdown(trades: Trade[]) {
  const gp = trades.filter(t => t.GrossPnL > 0).reduce((s, t) => s + t.GrossPnL, 0);
  const gl = trades.filter(t => t.GrossPnL < 0).reduce((s, t) => s + t.GrossPnL, 0);
  const fees = trades.reduce((s, t) => s + t.Fees, 0), slip = trades.reduce((s, t) => s + t.SlippageCost, 0);
  const rows = [{ label: 'Gross profit', amount: gp }, { label: 'Gross loss', amount: gl }, { label: 'Commission', amount: -fees }, { label: 'Slippage', amount: -slip }];
  const total = rows.reduce((s, r) => s + Math.abs(r.amount), 0);
  return rows.map(r => ({ ...r, share: total ? (Math.abs(r.amount) / total) * 100 : 0 }));
}
/** Rolling statistic over equity returns. */
export function rolling(run: Run, window: number, kind: 'vol' | 'sharpe') {
  const eq = run.equity; const r: number[] = [];
  for (let i = 1; i < eq.length; i++) r.push(eq[i].equity / eq[i - 1].equity - 1);
  const x: string[] = [], y: number[] = [];
  for (let i = window; i <= r.length; i++) {
    const w = r.slice(i - window, i); const m = w.reduce((a, b) => a + b, 0) / window;
    const sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / (window - 1));
    x.push(eq[i].date.slice(0, 10));
    y.push(kind === 'vol' ? sd * Math.sqrt(252) * 100 : sd > 0 ? (m / sd) * Math.sqrt(252) : NaN);
  }
  return { x, y };
}
export const evalKind = (label: string) => ({ full: 'Exploratory', training: 'Training', validation: 'Validation', test: 'Final test' } as Record<string, string>)[label] ?? 'Exploratory';
