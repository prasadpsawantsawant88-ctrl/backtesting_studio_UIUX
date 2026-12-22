// Stacked bar, marker rows and donut, built to the measurements in the design spec.
import { inr, intFmt } from '@/lib/format';

const CATS = ['var(--coral)', 'var(--yellow)', 'var(--ink)', 'var(--sage)', 'var(--plum)', 'var(--blue)'];
export const catColor = (i: number) => CATS[i % CATS.length];

export function StackedBar({ parts }: { parts: { value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return <div className="flex h-1 w-full max-w-[439px]" role="img" aria-label="Share of trades by exit reason">{parts.filter(p => p.value > 0).map((p, i) => <div key={i} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}</div>;
}

export interface MarkerRow { color: string; label: string; count: number; amount: number; muted: string }
export function MarkerRows({ rows }: { rows: MarkerRow[] }) {
  return (
    <div className="max-w-[560px] grid gap-3 mb-5">
      {rows.map(r => (
        <div key={r.label} className="grid items-center gap-x-2 gap-y-1 grid-cols-[12px_1fr_auto_auto] xl:grid-cols-[12px_1fr_auto_auto_auto]">
          <span className="w-[11px] h-[11px] rounded-mark mt-[1px]" style={{ background: r.color }} aria-hidden />
          <span className="text-base13 text-body break-words">{r.label}</span>
          <span className="text-base13 text-body num">{intFmt(r.count)}</span>
          <span className="text-base13 text-body num text-right">{inr(r.amount)}</span>
          <span className="text-base13 text-muted num whitespace-nowrap max-xl:col-start-2 max-xl:col-span-3">{r.muted}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ segments }: { segments: { value: number; color: string; label: string }[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  let start = 338;
  return (
    <svg width="170" height="170" viewBox="0 0 170 170" role="img" aria-label={'Breakdown: ' + segments.map(s => s.label).join(', ')} className="shrink-0">
      <g transform="translate(85 85) rotate(-90)">
        {total === 0 ? <circle r="63" fill="none" stroke="var(--border)" strokeWidth="36" /> : segments.map((s, i) => {
          const deg = (s.value / total) * 360; const el = <circle key={i} r="63" fill="none" stroke={s.color} strokeWidth="36" strokeDasharray={`${deg * 1.0996} 400`} transform={`rotate(${start})`} />;
          start += deg; return el;
        })}
      </g>
    </svg>
  );
}
