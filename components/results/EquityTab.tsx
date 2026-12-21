'use client';
import { useMemo, useState } from 'react';
import { Plot, ChartFrame, lineTrace, useTokens } from '../Plot';
import { PriceChart } from '../PriceChart';
import { LegendChip, Chip, Banner } from '../ui';
import { inr, ratio } from '@/lib/format';
import type { Result, Run } from '@/lib/types';

/** Equity chart with legend chips. Reads the stored equity series only; nothing is recomputed. */
export function EquityChart({ result, run, height = 321 }: { result: Result; run: Run; height?: number }) {
  const t = useTokens(); const [off, setOff] = useState<Record<string, boolean>>({});
  const cap = run.overview.starting_capital ?? run.equity[0]?.equity;
  const hasBench = run.benchmark?.available;
  const data = useMemo(() => {
    if (!t.grid) return [];
    const x = run.equity.map(e => e.date.slice(0, 10)); const eqMap = new Map(run.equity.map(e => [e.date.slice(0, 10), e.equity]));
    const exits = run.trades.filter(tr=>tr.ExitTime && !tr.Status.startsWith("Open")).map(tr => tr.ExitTime.slice(0, 10)).filter(d => eqMap.has(d));
    const tr = [
      { ...lineTrace(x, run.equity.map(e => e.equity), t['teal-line'], { fill: true, name: 'Strategy', hidden: off.s, hover: '%{y:,.0f}' }) },
      lineTrace(run.buy_hold_equity.map(e => e.date.slice(0, 10)), run.buy_hold_equity.map(e => e.equity), t.benchmark, { width: 1.5, dash: 'dash', name: 'Buy and hold (same costs)', hidden: off.b, hover: '%{y:,.0f}' }),
    ] as any[];
    if (hasBench) tr.push(lineTrace(run.benchmark.equity.map((e: any) => e.date), run.benchmark.equity.map((e: any) => e.equity), t.blue, { width: 1.5, dash: 'dot', name: `Benchmark ${result.strategy.benchmark}`, hidden: off.m, hover: '%{y:,.0f}' }));
    tr.push({ x: exits, y: exits.map(d => eqMap.get(d)), type: 'scatter', mode: 'markers', marker: { color: t['teal-line'], size: 7.4 }, name: 'Trade exits', hoverinfo: 'skip', visible: off.s ? 'legendonly' : true });
    return tr;
  }, [t, run, off, hasBench, result.strategy.benchmark]);
  const layout = useMemo(() => ({
    yaxis: { tickformat: ',.0f', tickprefix: '₹' }, hovermode: 'x unified',
    shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: cap, y1: cap, line: { color: t.muted, width: 1, dash: 'dot' } }],
    annotations: [{ xref: 'paper', x: 0, y: cap, yanchor: 'bottom', xanchor: 'left', showarrow: false, text: `Start ${inr(cap)}`, font: { size: 9, color: t.muted } }],
  }), [cap, t]);
  const rows = run.equity.map(e => [e.date.slice(0, 10), inr(e.equity), `${e.drawdown_pct.toFixed(2)}%`]);
  return (
    <div>
      <ChartFrame columns={['Date', 'Equity', 'Drawdown']} rows={rows} caption="Equity curve data"><Plot data={data} layout={layout} height={height} /></ChartFrame>
      <div className="flex flex-wrap gap-3 mt-3">
        <LegendChip color={t['teal-line'] || '#0e5a6a'} label="Strategy" off={off.s} onClick={() => setOff(o => ({ ...o, s: !o.s }))} />
        <LegendChip color={t.benchmark || '#8a93a6'} dashed label="Buy and hold (same costs)" off={off.b} onClick={() => setOff(o => ({ ...o, b: !o.b }))} />
        {hasBench && <LegendChip color={t.blue || '#207e9f'} dashed label={`Benchmark ${result.strategy.benchmark}`} off={off.m} onClick={() => setOff(o => ({ ...o, m: !o.m }))} />}
      </div>
    </div>
  );
}

export function EquityTab({ result, run }: { result: Result; run: Run }) {
  const [sub, setSub] = useState('equity');
  const url = run.native_html_path || "";
  const m = run.overview;
  return (
    <div className="px-4 lg:pl-[50px] lg:pr-[22px] py-6">
      <div className="flex gap-2 mb-4" role="group" aria-label="Chart type">
        <Chip active={sub === 'equity'} onClick={() => setSub('equity')}>Equity</Chip>
        <Chip active={sub === 'price'} onClick={() => setSub('price')}>Price and trades</Chip>
        <Chip active={sub === 'native'} onClick={() => setSub('native')}>Native chart</Chip>
      </div>
      {sub === 'equity' && <>
        <EquityChart result={result} run={run} />
        <p className="text-chip text-muted mt-3">Peak equity {inr(run.native_stats['Equity Peak [$]'])}. Strategy {ratio(m.total_return_pct)}% return vs executable buy and hold {ratio(m.buy_hold_return_executable_pct)}% with the same costs. Dots mark trade exits.</p>
      </>}
      {sub === 'price' && <PriceChart run={run as any} source={{ instrument: result.strategy.instrument, benchmark: result.strategy.benchmark, timeframe: result.strategy.timeframe, data: result.request?.data ?? {}, start: run.start.slice(0, 10), end: run.end.slice(0, 10) }} />}
      {sub === 'native' && (run.native_html_path ? <iframe title="Native backtesting.py chart" src={url} className="w-full h-[640px] border border-line bg-white" /> : <Banner kind="warn">The native interactive chart was not generated for this run. {run.notes.find(n => n.includes('Native')) ?? ''}</Banner>)}
    </div>
  );
}
