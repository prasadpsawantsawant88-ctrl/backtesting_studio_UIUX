'use client';
import {report} from '@/lib/exports';
import {fileName} from '@/lib/reportRows';
// Assembles the 8 result tabs. Tab choice is mirrored in the URL hash; assumptions are visible on every tab.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Banner, Button, Card, Chip, EvalBadge, Menu, MenuItem, ProgressBar, SyntheticRibbon, Tabs, useHashTab } from '../ui';
import { Overview } from './Overview';
import { StatsTab } from './StatsTab';
import { EquityTab } from './EquityTab';
import { DrawdownTab } from './DrawdownTab';
import { TradesTab } from './TradesTab';
import { PerformanceTab } from './PerformanceTab';
import { RiskTab } from './RiskTab';
import { DefinitionTab } from './DefinitionTab';
import { downloadUrl } from '@/lib/api';
import { evalKind } from '@/lib/analytics';
import { priceNote } from '@/lib/evidence';
import { useApp } from '@/lib/state';
import { inr, rate } from '@/lib/format';
import type { Result } from '@/lib/types';

const TABS = [
  {id:'overview',label:'Overview'}, {id:'equity',label:'Equity curve'},
  {id:'drawdown',label:'Drawdowns'}, {id:'trades',label:'Trade history'},
  {id:'performance',label:'Returns'}, {id:'risk',label:'Risk'},
  {id:'statistics',label:'Statistics'}, {id:'definition',label:'Strategy'}
];
const FORMATS: [string, string, string][] = [
  ['pdf', 'PDF report', 'report.pdf'], ['xlsx', 'Excel workbook', 'results.xlsx'], ['csv_zip', 'CSV files (zip)', 'csv.zip'],
  ['json', 'JSON manifest', 'manifest.json'], ['html', 'Interactive HTML', 'chart.html'],
];

function ExportMenu({ result, run }: { result: Result; run: Result['runs'][number] }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null); const [failed, setFailed] = useState<string | null>(null);
  const go = async (fmt: string, name: string) => {
    setBusy(fmt); setFailed(null);
    try {
      const blob = await report(downloadUrl(result.id,fmt,run.label)); const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${fileName(run.overview.instrument, run.overview.strategy, run.label)}_${name}`; a.style.display = 'none';
      document.body.appendChild(a); a.click();                         // attached to the page: some browsers ignore a detached link
      setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 30000);   // revoking at once can cancel the save
      toast(`${name} downloaded. Check your Downloads folder.`);
    } catch (e: any) { setFailed(fmt); toast(`Export failed: ${e.message}`, 'error'); } finally { setBusy(null); }
  };
  return (
    <Menu trigger={({ toggle }) => <Button onClick={toggle} aria-haspopup="menu">Download report</Button>}>
      {close => <>
        {FORMATS.map(([f, label, name]) => <MenuItem key={f} disabled={!!busy} onClick={async () => { await go(f, name); close(); }}>{busy === f ? 'Preparing…' : label}{failed === f ? ' (retry)' : ''}</MenuItem>)}
        {busy && <div className="px-3 pb-2"><ProgressBar value={60} /></div>}
      </>}
    </Menu>
  );
}

export function ResultsView({ result }: { result: Result }) {
  const [tab, setTab] = useHashTab(TABS.map(t => t.id), 'overview');
  const [label, setLabel] = useState(result.runs.find(r=>r.label==='validation')?.label ?? result.runs[0].label);
  const run = result.runs.find(r => r.label === label) ?? result.runs[0];
  const synthetic = result.data.meta.provider === 'synthetic_demo';
  const a = result.assumptions, split = result.runs.length > 1;
  const slot = typeof document !== 'undefined' ? document.getElementById('header-slot') : null;
  const body = { overview: Overview, statistics: StatsTab, equity: EquityTab, drawdown: DrawdownTab, trades: TradesTab, performance: PerformanceTab, risk: RiskTab, definition: DefinitionTab }[tab] ?? Overview;
  const notes=Array.from(new Set<string>([...run.warnings,...result.data.quality.warnings]));
  const Body = body as any;
  return (
    <div className="grid grid-cols-1 gap-3">
      {synthetic && <SyntheticRibbon />}
      {slot && createPortal(<ExportMenu result={result} run={run} />, slot)}
      <Card>
        <div className="hidden lg:block"><Tabs tabs={TABS} active={tab} onChange={setTab} /></div>
        <label className="lg:hidden flex items-center gap-3 p-4 border-b border-line">View
          <select className="flex-1 min-w-0 bg-surface border border-line p-2" value={tab} onChange={e=>setTab(e.target.value)}>
            {TABS.map(t=><option value={t.id} key={t.id}>{t.label}</option>)}
          </select>
        </label>
        <div className="px-4 lg:px-6 py-3 border-b border-line flex flex-wrap items-center gap-x-4 gap-y-2 text-chip text-muted" aria-label="Assumptions">
          <EvalBadge kind={evalKind(run.label)} locked={run.label === 'test'} /><strong className="text-body">{run.start.slice(0,10)} – {run.end.slice(0,10)}</strong>
          <span>Sample capital {inr(run.overview.starting_capital)}</span>
          <details><summary className="cursor-pointer underline">Execution assumptions</summary>
          <span>Signals on completed bar, filled at next open · </span><span>Commission {rate(a.commission_rate_per_side * 100)} + slippage {rate(a.slippage_rate_per_side * 100)} per side</span>
          </details>
          {split && <span className="flex flex-wrap gap-[7px] ml-auto" role="group" aria-label="Evaluation segment">{result.runs.map(r => <Chip key={r.label} active={r.label === run.label} onClick={() => setLabel(r.label)}>{evalKind(r.label)}</Chip>)}</span>}
        </div>
        <div className="px-4 lg:px-6 pt-3 grid gap-2 text-base13">
          {result.strategy_warnings.map(w=><p key={w} className="text-muted">{w}</p>)}
          <p className="text-muted">{priceNote(result.data.meta,result.data.quality)}</p>
          {notes.length>0&&<details key={run.label}>
            <summary className="cursor-pointer text-warn">{notes.length} simulation notes · {run.trades.length} trades in this window</summary>
            {notes.map(w=><Banner key={w} kind="warn">{w}</Banner>)}
          </details>}
        </div>
        <Body navigate={setTab} key={run.label + tab} result={result} run={run} />
      </Card>
    </div>
  );
}
