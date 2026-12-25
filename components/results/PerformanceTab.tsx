'use client';
import { useMemo } from 'react';
import { ChartFrame, Plot, lineTrace, useTokens } from '../Plot';
import { Section, StatBlock, Unavailable } from '../ui';
import { DataTable } from '../DataTable';
import { inr, ratio, ret, signClass } from '@/lib/format';
import type { Run } from '@/lib/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function PerformanceTab({ run }: { run: Run }) {
  const t = useTokens(); const ta = run.trade_analysis;
  const years = Object.keys(run.monthly_heatmap).sort();
  const heat = useMemo(() => {
    if (!t.grid) return [];
    const z = years.map(y => MONTHS.map((_, m) => run.monthly_heatmap[y][m + 1] ?? null));
    return [{ type: 'heatmap', x: MONTHS, y: years, z, zmid: 0, colorscale: [[0, t.loss], [0.5, t.surface], [1, t.gain]], showscale: false, text: z.map(r => r.map(v => (v == null ? '' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`))), texttemplate: '%{text}', textfont: { size: 12, color: t.text }, hovertemplate: '%{y} %{x}: %{z:.2f}%<extra></extra>', xgap: 1, ygap: 1 }];
  }, [t, run, years]);
  const hist = useMemo(() => {
    if (!t.grid || !ta.available) return [];
    const e = ta.histogram.edges, c = ta.histogram.counts; const mid = c.map((_: number, i: number) => (e[i] + e[i + 1]) / 2);
    return [{ type: 'bar', x: mid, y: c, marker: { color: mid.map((m: number) => (m >= 0 ? t.gain : t.loss)) }, hovertemplate: '%{x:.2f}%: %{y} trades<extra></extra>' }];
  }, [t, ta]);
  const cum = useMemo(() => (!t.grid || !ta.available ? [] : [lineTrace(ta.cumulative_pnl.map((p: any) => p.trade), ta.cumulative_pnl.map((p: any) => p.cum_pnl), t['teal-line'], { shape: 'hv', name: 'Cumulative net P&L', hover: '₹%{y:,.0f}' })]), [t, ta]);
  const per = (rows: { period: string; return_pct: number }[], len: number) => rows.map(r => ({ period: r.period.slice(0, len), return_pct: r.return_pct }));
  return (
    <div className="px-4 lg:px-6 py-6">
      <Section title="Monthly returns" />
      <ChartFrame columns={['Month', 'Return %']} rows={run.periodic_returns.monthly.map((m: any) => [m.period.slice(0, 7), m.return_pct.toFixed(2)])} caption="Monthly returns">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Monthly returns by year"><div className="min-w-[660px]"><Plot data={heat} height={Math.max(160, years.length * 34 + 60)} layout={{ hovermode: 'closest', yaxis: { autorange: 'reversed', type: 'category' }, xaxis: { side: 'top' } }} /></div></div>
      </ChartFrame>
      <p className="text-chip text-muted mt-1">Each cell shows a percentage. Returns are calendar-period changes in strategy equity.</p>
      <div className="grid gap-8 lg:grid-cols-2 mt-8">
        <div><h3 className="text-section font-semibold text-text mb-2">Quarterly</h3><DataTable caption="Quarterly returns" dense pageSizes={[25]} rows={per(run.periodic_returns.quarterly, 7)} cols={[{ key: 'period', label: 'Quarter end' }, { key: 'return_pct', label: 'Return', align: 'right', render: r => <span className={signClass(r.return_pct)}>{ret(r.return_pct)}</span> }]} /></div>
        <div><h3 className="text-section font-semibold text-text mb-2">Annual</h3><DataTable caption="Annual returns" dense pageSizes={[25]} rows={per(run.periodic_returns.annual, 4)} cols={[{ key: 'period', label: 'Year' }, { key: 'return_pct', label: 'Return', align: 'right', render: r => <span className={signClass(r.return_pct)}>{ret(r.return_pct)}</span> }]} /></div>
      </div>
      <h3 className="text-section font-semibold text-text mt-8 mb-2">Trades</h3>
      {!ta.available ? <p className="text-body">{ta.reason}</p> : <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6 mb-6">
          <StatBlock label="Avg. winner" value={ta.avg_winner_pct == null ? <Unavailable reason="No winning trades." /> : ret(ta.avg_winner_pct)} caption={ta.avg_winner_inr != null ? inr(ta.avg_winner_inr) : undefined} />
          <StatBlock label="Avg. loser" value={ta.avg_loser_pct == null ? <Unavailable reason="No losing trades." /> : ret(ta.avg_loser_pct)} caption={ta.avg_loser_inr != null ? inr(ta.avg_loser_inr) : undefined} />
          <StatBlock label="Winning trades, after costs" value={inr(ta.gross_profit_inr)} /><StatBlock label="Losing trades, after costs" value={inr(ta.gross_loss_inr)} />
          <StatBlock label="Payoff ratio" tip="Average winner divided by average loser (absolute)." value={ta.payoff_ratio == null ? <Unavailable reason="Needs at least one winner and one loser." /> : ratio(ta.payoff_ratio)} />
          <StatBlock label="Max consecutive wins" value={ta.max_consecutive_wins} /><StatBlock label="Max consecutive losses" value={ta.max_consecutive_losses} />
          <StatBlock label="Time in market" value={run.native_stats['Exposure Time [%]'] == null ? 'n/a' : run.native_stats['Exposure Time [%]'].toFixed(2) + '%'} />
        </div>
        <div className="grid gap-8 lg:grid-cols-2">
          <div><h3 className="text-section font-semibold text-text mb-1">Trade P&L distribution (% return)</h3><ChartFrame columns={['Bin centre %', 'Trades']} rows={ta.histogram.counts.map((c: number, i: number) => [((ta.histogram.edges[i] + ta.histogram.edges[i + 1]) / 2).toFixed(2), c])} caption="Trade return histogram"><Plot data={hist} height={280} layout={{ hovermode: 'closest', bargap: 0.05, shapes: [{ type: 'line', x0: 0, x1: 0, yref: 'paper', y0: 0, y1: 1, line: { color: t.muted, width: 1 } }], xaxis: { ticksuffix: '%' } }} /></ChartFrame></div>
          <div><h3 className="text-section font-semibold text-text mb-1">Cumulative net P&L by trade</h3><ChartFrame columns={['Trade', 'Cumulative ₹']} rows={ta.cumulative_pnl.map((p: any) => [p.trade, inr(p.cum_pnl)])} caption="Cumulative P&L"><Plot data={cum} height={280} layout={{ yaxis: { tickprefix: '₹', tickformat: ',.0f' }, xaxis: { title: { text: 'Trade number', font: { size: 10 } } } }} /></ChartFrame></div>
        </div>
      </>}
    </div>
  );
}
