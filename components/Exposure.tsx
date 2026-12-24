'use client';
import Link from 'next/link';
import {useState} from 'react';
import {exposure,type Position,type Trade} from '@/lib/exposure';
import {fmt} from '@/lib/portfolio';
import {Button} from './ui';
type Tracked={id:string;symbol:string;name:string;scan?:string};
const tone=(n:number)=>n<0?'text-loss':n>0?'text-gain':'';
export function Exposure({open,trades,tracked,runs,matches,reset}:{open:Position[];trades:Trade[];tracked:Tracked[];runs:string[];matches:(symbol:string,name:string)=>boolean;reset:()=>void}){
  const [by,setBy]=useState<'name'|'symbol'>('name');
  const all=exposure(open,trades,tracked,by);
  const groups=all.filter(g=>g.lines.some(l=>by==='name'?matches(l.label,g.key):matches(g.key,l.label)));
  if(!all.length)return <p>No purchases recorded. <Link className="text-primary underline" href="/">Open tracked strategies</Link> to record a simulated fill.</p>;
  return <div className="grid grid-cols-1 gap-3">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Group holdings">
      {([['name','By strategy'],['symbol','By company']] as const).map(([key,label])=><Button key={key} aria-pressed={by===key} variant={by===key?'primary':'secondary'} onClick={()=>setBy(key)}>{label}</Button>)}
    </div>
    <p className="text-chip text-muted">Share is each group's part of current holding value. Profit is before fees.</p>
    {!groups.length&&<p>No matches. <button className="underline text-primary" onClick={reset}>Reset filters</button></p>}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">{groups.map(g=><article key={g.key} className="border border-line rounded-card p-4 grid grid-cols-1 content-start gap-2 min-w-0">
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{g.key}</h3><span className="text-base13 num">{g.value?fmt(g.share)+'% of holdings':'Nothing held'}</span></div>
      <div className="h-2 rounded-full bg-canvas border border-line overflow-hidden" aria-hidden="true"><div className="h-full bg-primary" style={{width:g.share+'%'}}/></div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-base13">
        <div><dt className="text-muted">Invested</dt><dd className="num">₹{fmt(g.invested)}</dd></div>
        <div><dt className="text-muted">Current value</dt><dd className="num">₹{fmt(g.value)}</dd></div>
        <div><dt className="text-muted">Open P&amp;L</dt><dd className={'num font-semibold '+tone(g.openPnl)}>₹{fmt(g.openPnl)}</dd></div>
        <div><dt className="text-muted">Realized P&amp;L</dt><dd className={'num font-semibold '+tone(g.realised)}>₹{fmt(g.realised)}</dd></div>
      </dl>
      <ul className="text-base13">{g.lines.map(l=>{
        const row=tracked.find(r=>r.id===l.id);
        return <li key={l.label+l.id} className="border-t border-line flex flex-wrap items-center gap-x-3 min-h-11">
          <span className="flex-1 min-w-[140px] py-1"><strong>{l.label}</strong> · {[l.open&&'Held',l.closed&&l.closed+' closed'].filter(Boolean).join(' · ')}</span>
          {row?<>
            <Link className="text-primary underline min-h-11 flex items-center" href={'/#holding-'+row.id} aria-label={'View '+row.symbol+' '+row.name+' on dashboard'}>View strategy</Link>
            {runs.includes(row.id)&&<Link className="text-primary underline min-h-11 flex items-center" href={'/results/?id='+row.id+(row.scan?'&scan='+row.scan:'')} aria-label={'Backtest results for '+row.symbol+' '+row.name}>Backtest</Link>}
          </>:<span className="text-muted">No longer tracked</span>}
        </li>})}</ul>
    </article>)}</div>
  </div>
}
