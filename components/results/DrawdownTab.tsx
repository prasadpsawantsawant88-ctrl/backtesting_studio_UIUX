'use client';
import { useMemo, useState } from 'react';
import { ChartFrame, Plot, lineTrace, useTokens } from '../Plot';
import { Chip, Section } from '../ui';
import { DataTable } from '../DataTable';
import { ret } from '@/lib/format';
import { days, summary } from '@/lib/drawdown';
import type { Run } from '@/lib/types';

export function DrawdownTab({ run, compact=false }: { run: Run; compact?:boolean }) {
  const t = useTokens(); const [by, setBy] = useState<'depth' | 'length'>('depth');
  const eps = useMemo(() => [...run.drawdown_episodes].sort((a, b) => (by === 'depth' ? a.depth_pct - b.depth_pct : b.duration_days - a.duration_days)), [run, by]);
  const info = summary(run.drawdown_episodes);
  const data = useMemo(() => !t.grid ? [] : [{ ...lineTrace(run.equity.map(e => e.date.slice(0, 10)), run.equity.map(e => -Math.abs(e.drawdown_pct)), t['red-line'], { width: 1.5, fill: true, fillAlpha: 0.22, name: 'Drawdown', hover: '%{y:.2f}%' }) }], [t, run]);
  const layout = useMemo(() => ({ yaxis: { ticksuffix: '%', rangemode: 'tozero' } }), []);
  return (
    <div className={compact?"":"px-4 lg:px-6 py-6"}>
      <Section title="Drawdown analysis" />
      {info && <div className="grid gap-3 grid-cols-2 lg:grid-cols-3 mb-5 text-base13">
        {[
          ['Deepest decline',ret(info.deepest.depth_pct)],['Previous peak',info.deepest.start],
          ['Lowest point',info.deepest.trough],['Recovered on',info.deepest.recovery || 'Still below peak at window end'],
          ['Recovery time',info.afterTrough==null?'Not recovered':days(info.afterTrough)+' after lowest point'],
          ['Longest time below peak',days(info.longest.duration_days)+(info.longest.recovery?'':', still open')]
        ].map(([label,value])=><div key={label} className="bg-canvas p-3"><span className="text-muted">{label}</span><strong className="block mt-1">{value}</strong></div>)}
      </div>}
      <ChartFrame columns={['Date', 'Drawdown %']} rows={run.equity.map(e => [e.date.slice(0, 10), (-Math.abs(e.drawdown_pct)).toFixed(2)])} caption="Drawdown series"><Plot data={data} layout={layout} /></ChartFrame>
      <p className="text-chip text-muted mt-2">Zero marks the running peak. Lower values show larger losses from that peak. Durations are calendar days.</p>
      {!compact&&<><div className="flex items-center flex-wrap gap-2 mt-6 mb-2"><h3 className="text-section font-semibold text-text mr-2">Drawdown periods</h3>
        <Chip active={by === 'depth'} onClick={() => setBy('depth')}>Deepest</Chip><Chip active={by === 'length'} onClick={() => setBy('length')}>Longest</Chip></div>
      <DataTable caption="Drawdown periods" rows={eps} pageSizes={[25]} empty="No drawdowns: equity never fell below a previous peak."
        cols={[{ key: 'start', label: 'Peak date', render: r => <span className="whitespace-nowrap">{r.start}</span> }, { key: 'trough', label: 'Trough date' }, { key: 'recovery', label: 'Recovery date', render: r => r.recovery ?? 'not recovered' },
          { key: 'depth_pct', label: 'Depth', align: 'right', render: r => <span className="text-loss">{ret(r.depth_pct)}</span> }, { key: 'duration_days', label: 'Days below peak', align: 'right' }, { key: 'peak_to_trough_days', label: 'Peak to trough (days)', align: 'right' }, { key: 'recovery_days', label: 'Recovery (days)', align: 'right', sortValue: r => r.recovery ? r.duration_days - r.peak_to_trough_days : null, render: r => r.recovery ? r.duration_days - r.peak_to_trough_days : 'not recovered' }]} />
      </>}
    </div>
  );
}
