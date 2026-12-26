'use client';
import {useMemo,useState} from 'react';
import {barDate,history} from '@/lib/signals';
import {fmt,money,snapshot,LOOKBACK,type Watch} from '@/lib/portfolio';
import {Button} from './ui';

const STATUS={current:'Applies now',reversed:'Reversed',past:'No longer current'};

export function SignalHistory({items,day,names,matches,show}:{items:({h:Watch}&ReturnType<typeof snapshot>)[];day:number;names:Record<string,string>;matches:(symbol:string,name:string)=>boolean;show:(id:string)=>void}){
  const [kind,setKind]=useState('All'),[limit,setLimit]=useState(20);
  const events=useMemo(()=>items.flatMap(({h,series,exit})=>{
    const start=h.trackedSince??h.since;
    // A pending exit stays listed even when it is older than the window.
    const from=Math.max(start,Math.min(exit??day,day-LOOKBACK));
    return history(series,from,day,h.position?{exit}:undefined).map(e=>({...e,h,bar:series.bar(e.day),now:series.bar(day).close}));
  }).sort((a,b)=>b.day-a.day),[items,day]);
  const list=events.filter(e=>matches(e.h.strategy.instrument,e.h.strategy.name)&&(kind==='All'||(kind==='Applies now'?e.status==='current':e.kind===kind.toLowerCase().replace('entries','entry').replace('exits','exit'))));
  return <div className="grid gap-3 text-base13">
    <p className="text-chip text-muted">Recalculated from your saved rules and simulated prices, from the day tracking began, for up to {LOOKBACK} sessions. A pending exit is listed however old it is. Strategies you stopped tracking are not included.</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Signal type">{['All','Applies now','Entries','Exits'].map(v=><Button key={v} aria-pressed={kind===v} variant={kind===v?'primary':'secondary'} onClick={()=>{setKind(v);setLimit(20)}}>{v}</Button>)}</div>
    <p className="text-chip text-muted" role="status">{list.length} of {events.length} signals</p>
    {!list.length&&<p>{events.length?'No signals match.':'No signals since tracking began.'}</p>}
    <ol>{list.slice(0,limit).map(e=>{
      const symbol=e.h.strategy.instrument as string;
      const review=e.h.acked?.includes(e.day)?'Reviewed':(e.h.seenDay??0)>=e.day?'Cleared':'Not reviewed';
      return <li key={e.h.id+e.kind+e.day} className="border-t border-line py-3 grid gap-1">
        <div className="flex flex-wrap justify-between gap-x-3">
          <span><time dateTime={barDate(e.day)} className="num">{barDate(e.day)}</time> · <strong>{e.kind==='entry'?'Entry':'Exit'}</strong> · <strong>{symbol.replace('.NS','')}</strong>{names[symbol]&&' '+names[symbol]}</span>
          <strong className={e.status==='current'?'text-primary':'text-muted'}>{STATUS[e.status]}{e.reversed!=null?' on '+barDate(e.reversed):''}</strong>
        </div>
        <p>{e.h.strategy.name} · {review}{e.kind==='exit'&&!e.h.position?' · No holding recorded':''}</p>
        <p className="num">Close then {money(e.bar.close)} · latest {money(e.now)}</p>
        <p className="text-muted num">At the signal: {e.bar.values.map(v=>v.name+' '+fmt(v.current)).join(' · ')}</p>
        <div><button className="text-primary underline min-h-11" onClick={()=>show(e.h.id)} aria-label={'See current values for '+symbol+' '+e.h.strategy.name}>See current values</button></div>
      </li>})}</ol>
    {list.length>limit&&<div><Button onClick={()=>setLimit(limit+20)}>Show 20 more</Button></div>}
  </div>
}
