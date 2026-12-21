'use client';
import Link from 'next/link';
import {useState,useEffect,useMemo} from 'react';
import {api} from '@/lib/api';
import {barDate,latestBar,evaluate,supported} from '@/lib/signals';
import {useApp} from '@/lib/state';
import {Button} from './ui';
import type {Strategy} from '@/lib/types';

type Holding={id:string;scan:string;strategy:Strategy;since:number;entryDay:number;held:boolean;cagr:number|null;sharpe:number|null;drawdown:number|null};
const key='preview.tracked.v1';
const eventName='tracking-change';
function all():Holding[]{return JSON.parse(localStorage.getItem(key)||'[]')}
function save(rows:Holding[]){
  localStorage.setItem(key,JSON.stringify(rows));
  window.dispatchEvent(new Event(eventName));
}
function useTracked(){
  const [rows,setRows]=useState<Holding[]>([]);
  useEffect(()=>{
    function sync(){setRows(all())}
    sync();window.addEventListener(eventName,sync);window.addEventListener('storage',sync);
    return ()=>{window.removeEventListener(eventName,sync);window.removeEventListener('storage',sync)}
  },[]);
  return rows;
}
function identity(s:Strategy){return JSON.stringify([s.instrument,s.timeframe,s.entry_rules,s.exit_rules])}
export function TrackButton({id,scan}:{id:string;scan:string}){
  const {toast}=useApp();
  const rows=useTracked();
  const [busy,setBusy]=useState(false);
  const [existing,setExisting]=useState('');
  async function add(){
    setBusy(true);
    try{
      const r=await api('/api/backtests/'+id+'/results');
      if(r.signalDay==null||!supported(r.strategy))throw Error('Run a new daily scan to track this rule.');
      const items=all();
      const duplicate=items.find(h=>identity(h.strategy)===identity(r.strategy));
      if(duplicate){setExisting(duplicate.id);toast('Already tracked on the dashboard.');return}
      const w=r.runs.find((v:any)=>v.label==='validation')??r.runs.at(-1);
      const o=w.overview;
      save([{id,scan,strategy:r.strategy,since:r.signalDay,entryDay:r.signalDay,held:true,cagr:o.cagr_pct,sharpe:o.sharpe,drawdown:o.max_drawdown_pct},...items]);
      toast('Saved '+r.strategy.instrument+' as a simulated holding.');
    }catch(e:any){toast(e.message,'error')}finally{setBusy(false)}
  }
  const item=rows.find(r=>r.id===id||r.id===existing);
  return item?<Link className="text-primary underline" href={'/#holding-'+item.id}>View on dashboard</Link>:<Button disabled={busy} onClick={add}>{busy?'Saving…':'Save strategy'}</Button>
}
const f=(n:number|null)=>n==null?'—':n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function snapshot(h:Holding,day:number){
  const series=evaluate(h.strategy,h.since,day);
  let trigger:number|undefined;
  for(let i=h.since+1;i<=day;i++){
    const b=series.bar(i);
    if(h.held?b.sell:b.buy&&!b.sell){trigger=i;break}
  }
  const now=series.bar(day);
  return {series,now,trigger};
}
function HoldingCard({item:h,day}:{item:Holding;day:number}){
  const [future,setFuture]=useState<number|null>(null);
  const {toast,setAsset,setStrategy}=useApp();
  const [available,setAvailable]=useState(false);
  useEffect(()=>{api('/api/backtests').then(list=>setAvailable(list.some((r:any)=>r.id===h.id))).catch(()=>setAvailable(false))},[h.id]);
  const {series,now,trigger}=useMemo(()=>snapshot(h,future??day),[h,day,future]);
  const alert=trigger!=null;
  const label=h.held?(alert?'Sell signal':day===h.since?'Buy signal':'Hold'):(alert?'Buy signal':'Waiting for entry');
  const tone=h.held&&alert?'text-loss':alert||day===h.since&&h.held?'text-gain':'text-body';
  function update(remove=false){
    if(remove&&!confirm('Stop tracking '+h.strategy.instrument+'? The original run will stay in history.'))return;
    try{
      const rows=all();
      save(remove?rows.filter(x=>x.id!==h.id):rows.map(x=>x.id===h.id?{...x,held:!h.held,since:day,entryDay:h.held?h.entryDay:day}:x));
      setFuture(null);
    }catch{toast('Could not update browser storage.','error')}
  }
  function simulate(){
    const next=snapshot(h,day+180).trigger;
    if(next!=null)setFuture(next);else toast('No matching signal in the next 180 simulated bars.');
  }
  return <article id={'holding-'+h.id} className="border border-line rounded-pill p-4 grid gap-3 min-w-0 scroll-mt-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 className="font-semibold text-section">{h.strategy.instrument}</h3><p className="text-base13 text-muted">{h.strategy.name} · Daily</p></div>
      <strong role="status" className={'text-section '+tone}>{label}</strong>
    </div>
    {future!=null&&<p className="text-warn font-semibold">Scenario preview · {barDate(future)} · Saved position unchanged</p>}
    <p className="text-base13">{h.held?'Simulated holding since ':'Out of position since '}{barDate(h.since)}{alert&&<strong className={tone}> · {h.held?'Exit':'Entry'} triggered {barDate(trigger!)}</strong>}</p>
    <table className="w-full text-base13"><thead className="text-chip text-muted"><tr><th className="text-left">Indicator</th><th className="text-right">Previous<br/>{barDate(now.day-1)}</th><th className="text-right">Latest<br/>{barDate(now.day)}</th></tr></thead>
      <tbody>{now.values.map(v=><tr key={v.name} className="border-t border-line"><th className="text-left font-normal py-2">{v.name}</th><td className="text-right num">{f(v.previous)}</td><td className="text-right font-semibold num">{f(v.current)}</td></tr>)}</tbody>
    </table>
    <div className="text-base13"><div><strong>Buy</strong> · {series.entry}</div><div><strong>Sell</strong> · {series.exit}</div></div>
    {trigger!=null&&trigger!==now.day&&<details className="text-base13"><summary className="cursor-pointer">Values at trigger</summary>{series.bar(trigger).values.map(v=><p key={v.name}>{v.name} · {f(v.previous)} → {f(v.current)}</p>)}</details>}
    <p className="text-chip text-muted">Sample backtest · CAGR {f(h.cagr)}% · Sharpe {f(h.sharpe)} · Max DD {f(h.drawdown)}%</p>
    <div className="flex flex-wrap items-center gap-3 text-base13">
      {future!=null?<Button onClick={()=>setFuture(null)}>Return to latest</Button>:<>
        {h.held||alert?<Button onClick={()=>update()}>{h.held?'Mark sold':'Mark bought'}</Button>:null}
        {!alert&&<Button onClick={simulate}>{h.held?'Preview next exit':'Preview next entry'}</Button>}
        {available&&<Link className="text-primary underline" href={'/results/?id='+h.id+'&scan='+h.scan}>Results</Link>}
        <Link className="text-primary underline" href="/builder/" onClick={()=>{setAsset(null);setStrategy(structuredClone(h.strategy))}}>Open in builder</Link>
        <button className="text-muted underline" onClick={()=>update(true)}>Stop tracking</button>
      </>}
    </div>
  </article>
}
export function Tracker(){
  const rows=useTracked();
  const [day,setDay]=useState(latestBar);
  useEffect(()=>{
    const refresh=()=>setDay(latestBar());
    refresh();window.addEventListener('focus',refresh);
    const timer=setInterval(refresh,60000);
    return ()=>{window.removeEventListener('focus',refresh);clearInterval(timer)}
  },[]);
  const ordered=useMemo(()=>rows.map(h=>({h,exit:h.held&&snapshot(h,day).trigger!=null})).sort((a,b)=>Number(b.exit)-Number(a.exit)),[rows,day]);
  useEffect(()=>{
    if(location.hash.startsWith('#holding-'))document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },[rows]);
  return <section className="p-4 lg:px-6 grid gap-3 border-b border-line">
    <div className="flex flex-wrap justify-between gap-2 items-center"><h2 className="text-section font-semibold">Tracked strategies {rows.length>0&&<span className="text-muted">· {rows.length}</span>}</h2>
    <Link href="/universe/" className="text-primary underline">Top 100 scan</Link></div>
    {!rows.length?<p className="text-body">Choose Save strategy on a scan match to follow its indicators and exit signal here.</p>:<>
    <p className="text-base13 text-muted"><strong className="text-loss">{ordered.filter(x=>x.exit).length} sell signals</strong> · Simulated closes through {barDate(day)}. Signals follow saved rules only. No live quotes or orders.</p>
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{ordered.map(({h})=><HoldingCard key={h.id+'-'+day} item={h} day={day}/>)}</div>
    </>}
  </section>
}
