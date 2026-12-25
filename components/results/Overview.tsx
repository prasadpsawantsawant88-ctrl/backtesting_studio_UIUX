'use client';
import { useMemo, useState } from 'react';
import { DrawdownTab } from './DrawdownTab';
import { Donut, MarkerRows, StackedBar, catColor } from '../Breakdown';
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
          <Section title="Breakdown" />
          {nTr === 0 ? <p className="text-body">Nothing to break down without trades.</p> : <div className="flex flex-wrap items-center gap-4">
            <Donut segments={brk.map((b, i) => ({ value: b.share, color: catColor([0, 1, 3, 5][i]), label: b.label }))} />
            <div className="flex-1 min-w-[min(100%,280px)]">
              {brk.map((b, i) => (
                <div key={b.label} className="grid items-center min-h-10 gap-x-2" style={{ gridTemplateColumns: '11px minmax(0,1fr) auto 56px' }}>
                  <span className="w-[11px] h-[11px] rounded-mark" style={{ background: catColor([0, 1, 3, 5][i]) }} aria-hidden /><span className="text-base13 text-body truncate">{b.label}</span>
                  <span className="text-base13 text-body num text-right">{inr(b.amount)}</span><span className="text-base13 text-muted num text-right">{b.share.toFixed(1)}%</span>
                </div>))}
            </div>
          </div>}
          <div className="flex justify-end gap-[7px] mt-6 lg:mr-[19px]" role="group" aria-label="Filter breakdown by side">
            {(['all', 'Long', 'Short'] as const).map(s => <Chip key={s} active={side === s} onClick={() => setSide(s)}>{s === 'all' ? 'All' : s}</Chip>)}
          </div>
        </>}
      />
      <Hairline />
      <Split cols="lg:grid-cols-[minmax(0,1.093fr)_minmax(0,1fr)]"
        left={<>
          <Section title="Risk" />
          <div className="grid grid-cols-2 gap-x-6 gap-y-6 max-w-[460px]">
            <StatBlock label="Max. Drawdown [%]" tip={GLOSSARY['Max. Drawdown [%]']} value={v('Max. Drawdown [%]', ret)} tone={signClass(ns['Max. Drawdown [%]'])} />
            <StatBlock label="Sharpe Ratio" tip={GLOSSARY['Sharpe Ratio']} value={v('Sharpe Ratio', ratio)} />
            <StatBlock label="Sortino Ratio" tip={GLOSSARY['Sortino Ratio']} value={v('Sortino Ratio', ratio)} />
            <StatBlock label="Calmar Ratio" tip={GLOSSARY['Calmar Ratio']} value={v('Calmar Ratio', ratio)} />
          </div>
        </>}
        right={<>
          <Section title="Trade quality" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <StatBlock label="Win Rate [%]" tip={GLOSSARY['Win Rate [%]']} value={v('Win Rate [%]', rate)} />
            <StatBlock label="Profit Factor" tip={GLOSSARY['Profit Factor']} value={v('Profit Factor', ratio)} />
            <StatBlock label="Exposure Time [%]" tip={GLOSSARY['Exposure Time [%]']} value={v('Exposure Time [%]', rate)} />
          </div>
          <p className="text-chip text-muted mt-5">Executable buy and hold with the same costs: {ret(o.buy_hold_return_executable_pct)}. Native close-to-close buy and hold: {ret(o.buy_hold_return_native_pct)}.</p>
        </>}
      />
    </div>
  );
}
