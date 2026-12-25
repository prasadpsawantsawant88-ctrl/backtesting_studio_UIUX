import { Icon } from './Icons';
import { Banner, Help } from './ui';
import { intFmt } from '@/lib/format';

type Row = { ok: 'ok' | 'warn' | 'bad'; label: string; text: string; tip?: string };
export function DataQualityPanel({ quality, meta }: { quality: any; meta?: any }) {
  const q = quality;
  const rows: Row[] = [
    { ok: 'ok', label: 'First and last available bar', text: `${q.first_date.slice(0, 10)} to ${q.last_date.slice(0, 10)}` },
    { ok: q.observations >= 250 ? 'ok' : 'warn', label: 'Observations', text: intFmt(q.observations) },
    { ok: (q.business_days_without_a_bar ?? 0) > q.observations * 0.06 ? 'warn' : 'ok', label: 'Weekdays without a bar', text: q.business_days_without_a_bar != null ? String(q.business_days_without_a_bar) : 'n/a (intraday)', tip: q.missing_bar_note },
    { ok: q.duplicate_timestamps_removed ? 'warn' : 'ok', label: 'Duplicate timestamps', text: `${q.duplicate_timestamps_removed} removed` },
    { ok: q.non_positive_price_rows || q.inconsistent_ohlc_rows ? 'bad' : 'ok', label: 'Invalid prices', text: `${q.non_positive_price_rows} non-positive, ${q.inconsistent_ohlc_rows} inconsistent High/Low` },
    { ok: q.has_usable_volume ? 'ok' : 'warn', label: 'Volume', text: q.has_usable_volume ? `${q.missing_volume_rows} missing, ${q.zero_volume_rows} zero` : 'No usable volume' },
    { ok: 'ok', label: 'Adjustment convention', text: `${q.price_convention}. ${q.corporate_actions}` },
    { ok: 'ok', label: 'Timezone and calendar', text: q.timezone },
    { ok: q.history_complete === false ? 'warn' : 'ok', label: 'Requested range complete', text: q.history_complete === false ? 'No: history is shorter than requested' : 'Yes' },
    { ok: 'ok', label: 'Source', text: `${q.provider}${q.from_cache ? ' (cached)' : ''}, retrieved ${q.retrieved_at ?? 'n/a'}` },
  ];
  return (
    <div>
      <ul className="divide-y divide-line border-y border-line">
        {rows.map(r => (
          <li key={r.label} className="flex gap-3 py-2 items-start">
            <Icon name={r.ok === 'ok' ? 'check' : r.ok === 'warn' ? 'warn' : 'cross'} size={16} className={r.ok === 'ok' ? 'text-gain' : r.ok === 'warn' ? 'text-warn' : 'text-loss'} />
            <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:gap-3"><span className="sm:w-[210px] shrink-0 text-muted sm:text-body">{r.label}{r.tip && <Help text={r.tip} />}</span><span className="text-body min-w-0 break-words">{r.text}</span></div>
          </li>))}
      </ul>
      {q.warnings?.length > 0 && <div className="mt-3 grid gap-2">{q.warnings.map((w: string) => <Banner key={w} kind="warn">{w}</Banner>)}</div>}
    </div>
  );
}
