'use client';
import {report} from '@/lib/exports';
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
import { useApp } from '@/lib/state';
import { inr, rate } from '@/lib/format';
import type { Result } from '@/lib/types';

const TABS = [
  { id: 'overview', label: 'Overview' }, { id: 'statistics', label: 'Full native statistics' }, { id: 'equity', label: 'Equity curve' },
  { id: 'drawdown', label: 'Drawdown analysis' }, { id: 'trades', label: 'Trade log' }, { id: 'performance', label: 'Performance analysis' },
  { id: 'risk', label: 'Risk analysis' }, { id: 'definition', label: 'Strategy definition' },
];
const FORMATS: [string, string, string][] = [
  ['pdf', 'PDF report', 'report.pdf'], ['xlsx', 'Excel workbook', 'results.xlsx'], ['csv_zip', 'CSV files (zip)', 'csv.zip'],
  ['json', 'JSON manifest', 'manifest.json'], ['html', 'Interactive HTML', 'chart.html'],
];

function ExportMenu({ result, runLabel }: { result: Result; runLabel: string }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null); const [failed, setFailed] = useState<string | null>(null);
  const go = async (fmt: string, name: string) => {
    setBusy(fmt); setFailed(null);
    try {
      const blob = await report(downloadUrl(result.id,fmt,runLabel)); const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${result.id}_${name}`; a.style.display = 'none';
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
  const [label, setLabel] = useState(result.runs[0].label);
  const run = result.runs.find(r => r.label === label) ?? result.runs[0];
  const synthetic = result.data.meta.provider === 'synthetic_demo';
  const a = result.assumptions, split = result.runs.length > 1;
  const slot = typeof document !== 'undefined' ? document.getElementById('header-slot') : null;
  const body = { overview: Overview, statistics: StatsTab, equity: EquityTab, drawdown: DrawdownTab, trades: TradesTab, performance: PerformanceTab, risk: RiskTab, definition: DefinitionTab }[tab] ?? Overview;
  const Body = body as any;
  return (
    <div>
      {synthetic && <SyntheticRibbon />}
      {slot && createPortal(<ExportMenu result={result} runLabel={run.label} />, slot)}
      <Card>
        <div className="hidden lg:block"><Tabs tabs={TABS} active={tab} onChange={setTab} /></div>
        <label className="lg:hidden flex items-center gap-3 p-4 border-b border-line">View
          <select className="flex-1 min-w-0 bg-surface border border-line p-2" value={tab} onChange={e=>setTab(e.target.value)}>
            {TABS.map(t=><option value={t.id} key={t.id}>{t.label}</option>)}
          </select>
        </label>
        <div className="px-4 lg:px-[22px] py-3 border-b border-line flex flex-wrap items-center gap-x-4 gap-y-2 text-chip text-muted" aria-label="Assumptions">
          <EvalBadge kind={evalKind(run.label)} locked={run.label === 'test'} /><span className="font-semibold text-body">{result.strategy.name}</span><span>{result.strategy.instrument}</span>
          <span>Signals on completed bar, filled at next open</span><span>Commission {rate(a.commission_rate_per_side * 100)} + slippage {rate(a.slippage_rate_per_side * 100)} per side</span>
          <span>Capital {inr(result.strategy.initial_capital)}</span><span>Provider {result.data.meta.provider}</span><span>Historical simulation, not a forecast</span>
          {split && <span className="flex gap-[7px] ml-auto" role="group" aria-label="Evaluation segment">{result.runs.map(r => <Chip key={r.label} active={r.label === run.label} onClick={() => setLabel(r.label)}>{evalKind(r.label)}</Chip>)}</span>}
        </div>
        {Array.from(new Set<string>([...result.strategy_warnings, ...run.warnings, ...result.data.quality.warnings])).map((w: string, i: number) => <div key={i} className="px-4 lg:px-[22px] pt-3"><Banner kind="warn">{w}</Banner></div>)}
        <Body key={run.label + tab} result={result} run={run} />
      </Card>
    </div>
  );
}
