'use client';
import { useRouter } from 'next/navigation';
import { Button, Section } from '../ui';
import { DataQualityPanel } from '../DataQuality';
import { useApp } from '@/lib/state';
import { inr } from '@/lib/format';
import type { Result, Run } from '@/lib/types';

// Settings objects as words; unset entries are left out.
function show(v: any) {
  if (v === null || typeof v !== 'object') return String(v);
  const parts = Object.entries(v).filter(([, x]) => x != null).map(([k, x]) =>
    k.replace(/_/g, ' ') + ': ' + (k.endsWith('_rate') ? +(Number(x) * 100).toFixed(4) + '%' : String(x).replace(/_/g, ' ')));
  return parts.length ? parts.join(', ') : 'None';
}
const Row = ({ k, v }: { k: string; v: any }) => <tr><th scope="row" className="text-left font-normal px-3 h-8 border-b border-line text-muted w-[36%]">{k}</th><td className="px-3 border-b border-line break-words">{show(v)}</td></tr>;
export function DefinitionTab({ result, run }: { result: Result; run: Run }) {
  const { setStrategy, toast } = useApp(); const router = useRouter(); const s = result.strategy;
  const reuse = () => { setStrategy({ ...s }); toast('Strategy loaded into the builder.'); router.push('/builder/'); };
  return (
    <div className="px-4 lg:px-6 py-6 grid grid-cols-1 gap-8 [overflow-wrap:anywhere]">
      <div><Section title="Strategy definition" right={<Button onClick={reuse}>Use as template</Button>} />
        <p className="text-chip text-muted mb-2">Generated from the saved configuration of this run, not written by hand.</p>
        <p className="border-l-[3px] border-primary bg-canvas px-3 py-2 text-body">{result.description}</p></div>
      <div><h3 className="text-section font-semibold text-text mb-2">Configuration and assumptions</h3>
        <div className="border border-line overflow-auto"><table className="w-full table-fixed text-[13px]"><tbody>
          <Row k="Name and preset" v={`${s.name}${s.preset ? ` (preset: ${s.preset})` : ''}`} /><Row k="Instrument / benchmark" v={`${s.instrument} / ${s.benchmark ?? 'none'}`} />
          <Row k="Timeframe" v={s.timeframe} /><Row k="Mode" v={s.mode} /><Row k="Window evaluated" v={`${run.label}: ${run.start.slice(0, 10)} to ${run.end.slice(0, 10)}`} />
          <Row k="Initial capital" v={inr(s.initial_capital)} /><Row k="Position sizing" v={s.position_sizing} /><Row k="Risk limits" v={s.risk} /><Row k="Costs per side" v={s.costs} />
          <Row k="Leverage / cash reserve / lot size" v={`${s.leverage}x / ${s.min_cash_reserve_pct}% / ${s.lot_size}`} />
          {Object.entries(result.assumptions).filter(([k]) => !['leverage', 'commission_rate_per_side', 'slippage_rate_per_side'].includes(k)).map(([k, v]) => <Row key={k} k={k.replace(/_/g, ' ')} v={v as any} />)}
          <Row k="Engine" v={Object.entries(result.engine).map(([a, b]) => `${a} ${b}`).join(', ')} /><Row k="Backtest ID / created" v={`${result.id} / ${result.created_at}`} />
        </tbody></table></div></div>
      <div><h3 className="text-section font-semibold text-text mb-2">Strategy JSON (schema {s.schema_version})</h3>
        <pre tabIndex={0} aria-label="Saved strategy settings" className="font-mono text-code bg-canvas border border-line p-3 whitespace-pre-wrap overflow-auto max-h-[420px]">{JSON.stringify(s, null, 2)}</pre></div>
      <div><h3 className="text-section font-semibold text-text mb-2">Data quality</h3><DataQualityPanel quality={result.data.quality} meta={result.data.meta} />
        <p className="text-chip text-muted mt-2">Provider {result.data.meta.provider}, retrieved {result.data.meta.retrieved_at}. Warm-up history from {result.data.warmup_fetch_start ?? 'n/a'} was used for indicators only and is not part of the results.</p></div>
    </div>
  );
}
