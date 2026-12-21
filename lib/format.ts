// Number, currency, date and duration formats from the design spec. Undefined values are "n/a", never 0 or NaN.
export const NA = 'n/a';
const ok = (x: unknown): x is number => typeof x === 'number' && isFinite(x);

/** Indian digit grouping with a true minus: 135250 -> ₹1,35,250 */
export function inr(x: number | null | undefined, dec = 0): string {
  if (!ok(x)) return NA;
  const neg = x < 0;
  const [whole, frac] = Math.abs(x).toFixed(dec).split('.');
  let w = whole;
  if (w.length > 3) {
    let head = w.slice(0, -3); const tail = w.slice(-3); const parts: string[] = [];
    while (head.length > 2) { parts.unshift(head.slice(-2)); head = head.slice(0, -2); }
    if (head) parts.unshift(head);
    w = parts.join(',') + ',' + tail;
  }
  return (neg ? '−' : '') + '₹' + w + (dec ? '.' + frac : '');
}
/** Crore scale for headline figures: ₹1.25 Cr */
export function inrCompact(x: number | null | undefined): string {
  if (!ok(x)) return NA;
  return Math.abs(x) >= 1e7 ? (x < 0 ? '−' : '') + '₹' + (Math.abs(x) / 1e7).toFixed(2) + ' Cr' : inr(x, Math.abs(x) >= 1000 ? 0 : 2);
}
export const ratio = (x: number | null | undefined) => (ok(x) ? x.toFixed(2) : NA);
/** Rates (win rate, exposure): two decimals, no sign. */
export const rate = (x: number | null | undefined) => (ok(x) ? x.toFixed(2) + '%' : NA);
/** Returns: sign, arrow glyph and two decimals, so meaning never depends on colour. */
export function ret(x: number | null | undefined): string {
  if (!ok(x)) return NA;
  if (x === 0) return '0.00%';
  return (x > 0 ? '▲ +' : '▼ −') + Math.abs(x).toFixed(2) + '%';
}
export const signClass = (x: number | null | undefined) => (ok(x) ? (x > 0 ? 'text-gain' : x < 0 ? 'text-loss' : '') : 'text-muted');
export function inrSigned(x: number | null | undefined, dec = 0): string {
  if (!ok(x)) return NA;
  return (x > 0 ? '▲ +' : x < 0 ? '▼ ' : '') + inr(x, dec);
}
export const intFmt = (x: number | null | undefined) => (ok(x) ? Math.round(x).toLocaleString('en-IN') : NA);
export const dateOnly = (s?: string | null) => (s ? s.slice(0, 10) : NA);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function prose(s?: string | null) { if (!s) return NA; const d = new Date(s.slice(0, 10) + 'T00:00:00'); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
/** "22 days 00:00:00" -> "22 days"; sub-day durations -> "3h 20m". */
export function duration(s?: string | null): string {
  if (!s) return NA;
  const m = /^(\d+) days?(?: (\d+):(\d+):(\d+))?/.exec(s);
  if (m) {
    const d = +m[1], hh = +(m[2] ?? 0), mm = +(m[3] ?? 0);
    return d > 0 ? `${d} day${d === 1 ? '' : 's'}` : hh || mm ? `${hh}h ${mm}m` : '0 days';
  }
  const t = /^(\d+):(\d+):(\d+)/.exec(s);
  return t ? `${+t[1]}h ${+t[2]}m` : s;
}
const RATIO_KEYS = ['Sharpe Ratio', 'Sortino Ratio', 'Calmar Ratio', 'Profit Factor', 'SQN', 'Kelly Criterion', 'Beta'];
/** Format a native backtesting.py statistic by its label, keeping the label itself untouched. */
export function nativeValue(label: string, v: any): string {
  if (v === null || v === undefined) return NA;
  if (label === 'Start' || label === 'End') return dateOnly(String(v));
  if (label.includes('Duration') || label === 'Duration') return duration(String(v));
  if (label.includes('[$]')) return inr(v, 2);
  if (label === '# Trades') return intFmt(v);
  if (label.includes('[%]')) {
    if (/Return \[%\]|Trade \[%\]|Expectancy/.test(label) || label.startsWith('Alpha') || label.startsWith('Best') || label.startsWith('Worst') || label.includes('Drawdown')) return ret(v);
    return rate(v);
  }
  if (RATIO_KEYS.includes(label)) return ratio(v);
  return typeof v === 'number' ? v.toFixed(2) : String(v);
}
