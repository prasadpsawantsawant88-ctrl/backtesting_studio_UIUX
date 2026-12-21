'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banner, Button, Card, Chip, Input, Section } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import type { Preset } from '@/lib/types';
import { dateOnly } from '@/lib/format';

const SECTIONS = ['Indicator strategies', 'Candlestick strategies', 'Rule templates'];
const BLURB: Record<string, string> = {
  'Indicator strategies': 'Rules built from moving averages, oscillators, volatility, volume and price-structure indicators.',
  'Candlestick strategies': 'Rules that trigger on candlestick patterns (a bar or a few bars with a recognisable shape), alone or combined with a trend, volume, RSI or VWAP filter. All thresholds are percentages you can edit.',
  'Rule templates': 'Blank-ish starting points for your own percentage, price-level or volatility rules.',
};

function PresetCard({ p, vals, setVals, use }: { p: Preset; vals: Record<string, Record<string, number>>; setVals: any; use: (id: string) => void }) {
  return (
    <article className="border border-line rounded-pill p-3 flex flex-col gap-2 bg-surface">
      <div><h3 className="font-semibold">{p.name}</h3><div className="text-chip text-muted">{p.family} · {p.mode === 'long_short' ? 'long and short' : 'long only'} · {p.frequency}</div></div>
      <p className="text-base13 text-body">{p.desc}</p>
      {p.params.length > 0 && <div className="grid grid-cols-2 gap-2">{p.params.filter(x => typeof x.default === 'number').map(x => (
        <label key={x.name} className="text-chip text-muted">{x.name}<Input type="number" min={x.min} max={x.max} step={x.step} value={vals[p.id]?.[x.name] ?? (x.default as number)} onChange={e => setVals((v: any) => ({ ...v, [p.id]: { ...(v[p.id] ?? {}), [x.name]: +e.target.value } }))} /></label>))}</div>}
      <p className="text-chip text-muted"><strong>Limits:</strong> {p.limits}{p.needs_benchmark ? ' Needs a benchmark.' : ''}</p>
      <div className="mt-auto"><Button variant="primary" onClick={() => use(p.id)}>Use as template</Button></div>
    </article>);
}

export default function Library() {
  const { presets, loadPreset, setStrategy, toast, ready } = useApp(); const router = useRouter();
  const [fam, setFam] = useState('All'); const [vals, setVals] = useState<Record<string, Record<string, number>>>({});
  const [saved, setSaved] = useState<any[]>([]);
  useEffect(() => { api('/api/strategies').then(setSaved).catch(() => {}); }, []);
  const [section, setSection] = useState('All');
  const use = async (id: string) => { try { await loadPreset(id, vals[id]); toast('Preset loaded into the builder. Nothing has been run yet.'); router.push('/builder/'); } catch (e: any) { toast(e.message, 'error'); } };
  const useSaved = async (sid: number) => { try { const r = await api(`/api/strategies/${sid}`); setStrategy(r.definition); router.push('/builder/'); } catch (e: any) { toast(e.message, 'error'); } };
  if (!ready) return null;
  return (
    <Card><div className="p-4 lg:pl-[22px] lg:pr-[56px] grid gap-5">
      <Banner kind="info">Presets are textbook starting points, not recommendations. Whether any of them works on a given asset and period is exactly what a backtest is for, and a good past result does not predict a good future one.</Banner>
      <div className="flex gap-[7px] flex-wrap items-center" role="group" aria-label="Show section">
        <span className="text-chip text-muted">Show</span>
        {['All', ...SECTIONS].map(sec => <Chip key={sec} active={section === sec} onClick={() => { setSection(sec); setFam('All'); }}>{sec}{sec !== 'All' ? ` (${presets.filter(p => (p.section ?? 'Indicator strategies') === sec).length})` : ''}</Chip>)}
      </div>
      {SECTIONS.filter(sec => section === 'All' || section === sec).map(sec => {
        const inSec = presets.filter(p => (p.section ?? 'Indicator strategies') === sec);
        const fams = Array.from(new Set(inSec.map(p => p.family)));
        return (
          <section key={sec} className="grid gap-3" aria-label={sec}>
            <Section title={sec} />
            <p className="text-base13 text-body">{BLURB[sec]}</p>
            <div className="flex gap-[7px] flex-wrap" role="group" aria-label={`Filter ${sec} by family`}>
              {['All', ...fams].map(f => <Chip key={f} active={fam === f || (f === 'All' && !fams.includes(fam))} onClick={() => setFam(f)}>{f}</Chip>)}
            </div>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {inSec.filter(p => !fams.includes(fam) || p.family === fam).map(p => <PresetCard key={p.id} p={p} vals={vals} setVals={setVals} use={use} />)}
            </div>
          </section>);
      })}
      <Section title="Your saved strategies" />
      {saved.length === 0 ? <p className="text-body">None yet. Save a strategy from the builder; saving under the same name creates a new version and keeps the old ones.</p> :
        <ul className="divide-y divide-line border-y border-line">{saved.map(s => <li key={s.id} className="flex items-center gap-3 py-2"><span className="font-semibold">{s.name}</span><Chip>v{s.version}</Chip><span className="text-muted text-chip">{dateOnly(s.created_at)}</span><span className="flex-1" /><Button onClick={() => useSaved(s.id)}>Open in builder</Button></li>)}</ul>}
    </div></Card>
  );
}
