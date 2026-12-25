'use client';
import { useMemo, useState } from 'react';
import { DrawdownTab } from './DrawdownTab';
import { MarkerRows, StackedBar, catColor } from '../Breakdown';
import { Chip, Hairline, Section, Split, StatBlock, Unavailable } from '../ui';
import { EquityChart } from './EquityTab';
import { recoveryNote } from '@/lib/drawdown';
import { exitBreakdown, pnlBreakdown } from '@/lib/analytics';
import { GLOSSARY, naReason } from '@/lib/glossary';
import { inr, inrCompact, inrSigned, intFmt, rate, ratio, ret, signClass } from '@/lib/format';
import type { Result, Run } from '@/lib/types';

export function Overview({ result, run, navigate }: { result: Result; run: Run; navigate:(key:string)=>void }) {
  const [side, setSide] = useState<'all' | 'Long' | 'Short'>('all');
  const o = run.overview, ns = run.native_stats, nTr = o.n_trades ?? 0;
  const rows = useMemo(() => exitBreakdown(run.trades), [run]);
  const brk = useMemo(() => pnlBreakdown(side === 'all' ? run.trades : run.trades.filter(t => t.Side === side)), [run, side]);
  const na = (label: string) => <Unavailable reason={naReason(label, nTr)} />;
  const v = (label: string, f: (x: number) => string) => (ns[label] == null ? na(label) : f(ns[label]));
  const [curve,setCurve]=useState('equity');
  const hold=o.buy_hold_return_executable_pct;
  const delta=Number.isFinite(hold)&&Number.isFinite(o.total_return_pct)?o.total_return_pct-hold:null;
  const tiles=[
    ['CAGR',ret(o.cagr_pct),'Total return '+ret(o.total_return_pct),'performance',signClass(o.cagr_pct)],
    ['Net P&L',inrSigned(o.net_pnl),'Final equity '+inrCompact(o.final_equity),'equity',signClass(o.net_pnl)],
    ['Max drawdown',ret(o.max_drawdown_pct),recoveryNote(run.drawdown_episodes),'drawdown',signClass(o.max_drawdown_pct)],
    ['Win rate',rate(ns['Win Rate [%]']),nTr+' trades · Profit factor '+ratio(ns['Profit Factor']),'trades','']
  ];
  return (
    <div>
      <div className="grid gap-3 p-4 lg:p-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {tiles.map(([title,value,detail,dest,tone])=>
            <button key={title} onClick={()=>navigate(dest)} className="text-left border border-line bg-canvas rounded-pill hover:border-primary p-2 sm:p-3 min-w-0">
              <span className="text-base13">{title} ↗</span>
              <strong className={'block text-base sm:text-lg xl:text-2xl num my-1 break-words '+tone}>{value}</strong>
              <span className="text-chip text-muted">{detail}</span>
            </button>)}
        </div>
        <p className="text-base13">Buy and hold with the same costs returned <strong>{ret(hold)}</strong>.
          {delta!=null&&(' Strategy return was '+(Math.abs(delta)<0.005?'the same to two decimal places.':ratio(Math.abs(delta))+' percentage points '+(delta>0?'higher.':'lower.')))}
        </p>
        <div className="flex items-center flex-wrap gap-2">
          <Chip active={curve==='equity'} onClick={()=>setCurve('equity')}>Account value</Chip>
          <Chip active={curve==='drawdown'} onClick={()=>setCurve('drawdown')}>Loss from peak</Chip>
          <button className="ml-auto text-primary underline text-base13" onClick={()=>navigate(curve)}>Open analysis</button>
        </div>
        {curve==='equity'?<EquityChart result={result} run={run} height={285}/>:<DrawdownTab run={run} compact/>}
        <button className="text-primary underline justify-self-start" onClick={()=>navigate('trades')}>Review trade history →</button>
      </div>
      <Hairline />
      <Split
        left={<>
          <Section title="Trade outcomes" />
          <div className="flex items-baseline gap-3"><span className="text-big font-light text-text num">{intFmt(nTr)}</span><span className="text-base13 text-body">total trades, {run.trades.filter(t => t.Status.startsWith('Open')).length} open at the end</span></div>
          {nTr === 0 ? <p className="mt-4 text-body">No signal fired in this window, so there are no trades. A run with no trades is a valid result.</p> : <>
            <div className="mt-3 mb-7"><StackedBar parts={rows.map((r, i) => ({ value: r.count, color: catColor(i) }))} /></div>
            <MarkerRows rows={rows.map((r, i) => ({ color: catColor(i), label: r.label, count: r.count, amount: r.net, muted: r.avgDays == null ? 'n/a' : `${r.avgDays.toFixed(1)} days avg` }))} />
            <p className="text-chip text-muted -mt-2">By how each trade ended. Amounts are net P&L after commission and slippage. Colours are categories, not gains or losses.</p>
          </>}
        </>}
        right={<>
          <Section title="From trades to net result" />
          {nTr === 0 ? <p className="text-body">Nothing to break down without trades.</p> : <>
            <dl className="text-base13">
              {[...brk.rows, { label: 'Net P&L', amount: brk.net }].map((r, i) => <div key={r.label} className={'flex justify-between gap-3 py-2 border-b border-line ' + (i === brk.rows.length ? 'font-semibold' : '')}><dt>{r.label}</dt><dd className="num whitespace-nowrap">{inrSigned(r.amount)}</dd></div>)}
            </dl>
            <p className="text-chip text-muted mt-2">Slippage of about {inr(brk.slippage)} is already included in the fill prices.</p>
          </>}
          <div className="flex justify-end gap-[7px] mt-4" role="group" aria-label="Filter breakdown by side">
            {(['all', 'Long', 'Short'] as const).map(s => <Chip key={s} active={side === s} onClick={() => setSide(s)}>{s === 'all' ? 'All' : s}</Chip>)}
          </div>
        </>}
      />
      <Hairline />
      <div className="px-4 lg:px-6 py-6">
        <Section title="Other measures" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {['Sharpe Ratio', 'Sortino Ratio', 'Calmar Ratio'].map(k => <StatBlock key={k} label={k} tip={GLOSSARY[k]} value={v(k, ratio)} />)}
          <StatBlock label="Time in market" tip={GLOSSARY['Exposure Time [%]']} value={v('Exposure Time [%]', rate)} />
        </div>
      </div>
    </div>
  );
}
