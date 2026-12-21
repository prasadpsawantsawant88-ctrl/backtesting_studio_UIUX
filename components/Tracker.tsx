'use client';
import Link from 'next/link';
import {useEffect,useState,useMemo} from 'react';
import {api} from '@/lib/api';
import {barDate,latestBar,supported,evaluate} from '@/lib/signals';
import {useApp} from '@/lib/state';
import {Button,Input,Field} from './ui';
import {useBook,track,identity,update,snapshot,fmt,type Watch} from '@/lib/portfolio';
import type {Strategy} from '@/lib/types';

export function LibraryTrack({strategy,id}:{strategy:Strategy;id:string}){
  const {toast}=useApp();
  const {rows}=useBook();
  const found=rows.find(r=>identity(r.strategy)===identity(strategy));
  if(found)return <Link className="text-primary underline" href={'/#holding-'+found.id}>Tracked</Link>;
  if(!strategy.instrument||!supported(strategy)||strategy.timeframe!=='1d')return null;
  return <Button onClick={()=>{try{track({id:strategy.sourceRun||'library-'+id,strategy,since:latestBar(),...strategy.scanSnapshot});toast('Added to tracked opportunities.')}catch(e:any){toast(e.message,'error')}}}>Track strategy</Button>
}

export function TrackButton({id,scan,canTrack=true}:{id:string;scan:string;canTrack?:boolean}){
  const {toast}=useApp();
  const {rows}=useBook();
  const [busy,setBusy]=useState(false);
  const [existing,setExisting]=useState('');
  const [saved,setSaved]=useState(false);
  useEffect(()=>{setSaved(false);setExisting('');api('/api/strategies').then(list=>setSaved(list.some((s:any)=>s.definition.sourceRun===id)))},[id]);
  async function act(save:boolean){
    setBusy(true);
    try{
      const r=await api('/api/backtests/'+id+'/results');
      const w=r.runs.find((v:any)=>v.label==='validation')??r.runs.at(-1);
      const o=w.overview;
      const scanSnapshot={scan,cagr:o.cagr_pct,sharpe:o.sharpe,drawdown:o.max_drawdown_pct};
      if(save){
        const list=await api('/api/strategies');
        if(!list.some((s:any)=>s.definition.sourceRun===id))await api('/api/strategies',{method:'POST',body:{...r.strategy,sourceRun:id,scanSnapshot}});
        setSaved(true);toast('Saved in Strategies. No position recorded.');return;
      }
      const duplicate=rows.find(h=>identity(h.strategy)===identity(r.strategy));
      if(duplicate){setExisting(duplicate.id);toast('Already tracked.');return}
      track({id,strategy:r.strategy,since:latestBar(),...scanSnapshot});
      toast('Tracking '+r.strategy.instrument+'. No purchase recorded.');
    }catch(e:any){toast(e.message,'error')}finally{setBusy(false)}
  }
  const item=rows.find(r=>r.id===id||r.id===existing);
  return <div className="flex flex-wrap items-center gap-2 py-1">
    {saved?<Link className="text-primary underline" href="/library/">Saved in library</Link>:<Button disabled={busy} onClick={()=>act(true)}>Save strategy</Button>}
    {!canTrack?null:item?<Link className="text-primary underline" href={'/#holding-'+item.id}>View on dashboard</Link>:<Button disabled={busy} onClick={()=>act(false)}>Track strategy</Button>}
  </div>
}

function FillForm({h,close,day,price}:{h:Watch;close:()=>void;day:number;price:number}){
  const [date,setDate]=useState(barDate(day)),[qty,setQty]=useState(String(h.position?.qty||1)),[value,setValue]=useState('');
  const [error,setError]=useState('');
  const side=h.position?'sale':'purchase';
  return <form className="grid gap-3 bg-canvas p-3" onSubmit={e=>{
    e.preventDefault();
    try{update(h,h.position?'sell':'buy',{qty:Number(qty),price:Number(value),date});close()}catch(e:any){setError(e.message)}
  }}>
    <strong>Record {side} · {h.strategy.instrument}</strong>
    <p className="text-base13">Record a completed demo fill only. No order will be sent. Demo close ₹{fmt(price)}.</p>
    <div className="grid sm:grid-cols-3 gap-2">
      <Field label="Fill date"><Input type="date" required min={h.position?.date||'2020-01-06'} max={barDate(day)} value={date} onChange={e=>setDate(e.target.value)}/></Field>
      <Field label="Shares"><Input type="number" required min="1" step="1" disabled={!!h.position} value={qty} onChange={e=>setQty(e.target.value)}/></Field>
      <Field label="Fill price (₹)"><Input type="number" required min="0.01" step="0.01" value={value} onChange={e=>setValue(e.target.value)}/></Field>
    </div>
    {error&&<p role="alert" className="text-loss">{error}</p>}
    <div className="flex gap-2"><Button type="submit" variant="primary">Confirm {side}</Button><Button type="button" onClick={close}>Cancel</Button></div>
  </form>
}

function HoldingCard({item:h,day,available}:{item:Watch;day:number;available:boolean}){
  const [future,setFuture]=useState<number|null>(null);
  const [form,setForm]=useState(false);
  const {toast,setAsset,setStrategy}=useApp();
  const {series,now,exit,state}=useMemo(()=>snapshot(h,future??day),[h,future,day]);
  const p=h.position;
  const pnl=p?(now.close-p.price)*p.qty:0;
  const tone=state==='Sell'?'text-loss':state==='Buy'?'text-gain':'text-body';
  function simulate(){
    const next=evaluate(h.strategy,day,day+180);
    for(let i=day+1;i<=day+180;i++){
      const b=next.bar(i);
      if(p?b.sell:b.buy&&!b.sell){setFuture(i);return}
    }
    toast('No signal in the next 180 demo bars.');
  }
  function change(action:'review'|'remove'){
    if(action==='remove'&&!confirm('Stop tracking '+h.strategy.instrument+'?'))return;
    try{update(h,action)}catch(e:any){toast(e.message,'error')}
  }
  return <article id={'holding-'+h.id} className="border border-line rounded-pill p-4 grid content-start gap-3 min-w-0 scroll-mt-4">
    <div className="flex flex-wrap justify-between gap-2">
      <div><h3 className="font-semibold text-section">{h.strategy.instrument}</h3><p className="text-base13 text-muted">{h.strategy.name} · Daily</p></div>
      <strong role="status" className={'text-section '+tone}>{state}{state==='Buy'||state==='Sell'?' signal':''}</strong>
    </div>
    {future!=null&&<p className="text-warn font-semibold">Scenario preview · {barDate(future)} · No changes saved</p>}
    {h.legacy&&<div className="text-base13">Previously auto-tracked. Confirm a purchase below or <button className="underline" onClick={()=>change('review')}>keep as watch only</button>.</div>}
    {p?<div className="text-base13"><p>{p.qty} shares at ₹{fmt(p.price)} · {p.date} · {now.day-h.since} sessions elapsed</p>
      <p>Demo close ₹{fmt(now.close)} · Open P&amp;L <strong className={pnl>=0?'text-gain':'text-loss'}>₹{fmt(pnl)} ({fmt((now.close/p.price-1)*100)}%)</strong></p></div>:<p className="text-base13">No position · Demo close ₹{fmt(now.close)}</p>}
    <p className="text-base13"><strong>{exit!=null?'Exit triggered '+barDate(exit):state==='Buy'?'Entry triggered '+barDate(now.day):p?'Exit rule':'Entry rule'}</strong> · {p?series.exit:series.entry}</p>
    <table className="w-full text-base13"><thead className="text-chip text-muted"><tr><th className="text-left">Indicator</th><th className="text-right">Previous<br/>{barDate(now.day-1)}</th><th className="text-right">Latest<br/>{barDate(now.day)}</th></tr></thead>
      <tbody>{now.values.map(v=><tr key={v.name} className="border-t border-line"><th className="text-left font-normal py-2">{v.name}</th><td className="text-right num">{fmt(v.previous)}</td><td className="text-right font-semibold num">{fmt(v.current)}</td></tr>)}</tbody>
    </table>
    {now.values.length===2&&<p className="text-chip text-muted">Indicator gap · {fmt(now.values[0].current-now.values[1].current)} ({now.values[0].name} − {now.values[1].name})</p>}
    {exit!=null&&exit!==now.day&&<details className="text-base13"><summary className="cursor-pointer">Values at trigger</summary>{series.bar(exit).values.map(v=><p key={v.name}>{v.name} · {fmt(v.previous)} → {fmt(v.current)}</p>)}</details>}
    <div className="text-base13 text-muted">{p?'Buy · '+series.entry:'Sell · '+series.exit}</div>
    {h.cagr!=null&&<p className="text-chip text-muted">Sample backtest · CAGR {fmt(h.cagr)}% · Sharpe {fmt(h.sharpe)} · Max DD {fmt(h.drawdown)}%</p>}
    {form?<FillForm h={h} day={day} price={now.close} close={()=>setForm(false)}/>:<div className="flex flex-wrap items-center gap-3 text-base13">
      {future!=null?<Button onClick={()=>setFuture(null)}>Return to latest</Button>:<>
        <Button variant="primary" onClick={()=>setForm(true)}>{p?'Mark sold':'Mark as purchased'}</Button>
        {(state==='Hold'||state==='Waiting')&&<Button onClick={simulate}>{p?'Preview next exit':'Preview next entry'}</Button>}
        {available&&<Link className="text-primary underline" href={'/results/?id='+h.id+'&scan='+h.scan}>Results</Link>}
        <Link className="text-primary underline" href="/builder/" onClick={()=>{setAsset(null);setStrategy(structuredClone(h.strategy))}}>Open in builder</Link>
        {!p&&<button className="text-muted underline" onClick={()=>change('remove')}>Stop tracking</button>}
      </>}
    </div>}
  </article>
}

export function Tracker({portfolio=false}:{portfolio?:boolean}){
  const {rows,closed}=useBook();
  const [day,setDay]=useState(latestBar);
  const [runs,setRuns]=useState<string[]>([]);
  const [tab,setTab]=useState('Holdings');
  useEffect(()=>{
    api('/api/backtests').then(list=>setRuns(list.map((r:any)=>r.id)));
    const refresh=()=>setDay(latestBar());
    refresh();window.addEventListener('focus',refresh);
    const timer=setInterval(refresh,60000);
    return ()=>{window.removeEventListener('focus',refresh);clearInterval(timer)}
  },[]);
  const items=useMemo(()=>rows.map(h=>({h,...snapshot(h,day)})),[rows,day]);
  const positions=items.filter(i=>i.h.position);
  const total=positions.reduce((v,i)=>v+(i.now.close-i.h.position!.price)*i.h.position!.qty,0);
  const realized=closed.reduce((v,t)=>v+(t.exit.price-t.entry.price)*t.entry.qty,0);
  const actions=items.filter(i=>i.state==='Buy'||i.state==='Sell').sort((a,b)=>Number(b.state==='Sell')-Number(a.state==='Sell'));
  const transactions=[...closed.flatMap(t=>[{symbol:t.symbol,name:t.name,side:'Sell',...t.exit},{symbol:t.symbol,name:t.name,side:'Buy',...t.entry}]),...positions.map(({h})=>({symbol:h.strategy.instrument,name:h.strategy.name,side:'Buy',...h.position!}))].sort((a,b)=>b.date.localeCompare(a.date));
  useEffect(()=>{
    if(location.hash.startsWith('#holding-'))document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },[rows]);
  const cards=(list:typeof items)=><div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{list.map(({h})=><HoldingCard key={h.id+day+!!h.position} item={h} day={day} available={runs.includes(h.id)}/>)}</div>;
  return <section className="p-4 lg:p-6 grid grid-cols-1 gap-5 border-b border-line">
    <div className="flex flex-wrap gap-3 justify-between items-center">
      <div><h2 className="text-section font-semibold">{portfolio?'Position summary':'End-of-day overview'}</h2>
      <p className="text-chip text-muted">Simulated daily close · {barDate(day)} · {portfolio?'Gross P&L before fees':'Rule signals only'} · No live prices or orders</p></div>
      <Link className="text-primary underline" href={portfolio?'/':'/universe/'}>{portfolio?'Dashboard':'Top 100 scan'}</Link>
    </div>
    {portfolio?<div className="grid sm:grid-cols-3 gap-3">{[['Open positions',positions.length],['Open P&L','₹'+fmt(total)],['Realized P&L','₹'+fmt(realized)]].map(([k,v])=><div key={k} className="bg-canvas rounded-pill p-4"><div className="text-muted">{k}</div><strong className="text-section">{v}</strong></div>)}</div>:
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{['Sell','Buy','Hold','Waiting'].map(state=>{
        const list=items.filter(i=>i.state===state);
        return <a key={state} className="border border-line rounded-pill p-3 hover:border-tab-line" href={list.length?'#holding-'+list[0].h.id:'#actions'}>
          <div className={'font-semibold '+(state==='Sell'?'text-loss':state==='Buy'?'text-gain':'text-body')}>{state}</div>
          <strong className="text-[26px] num">{list.length}</strong></a>
      })}</div>}
    {portfolio?<div className="flex flex-wrap gap-2">{['Holdings','Closed positions','Transaction history'].map(t=><Button key={t} aria-pressed={tab===t} variant={tab===t?'primary':'secondary'} onClick={()=>setTab(t)}>{t}</Button>)}</div>:
      <div id="actions" className="grid gap-2"><h3 className="text-section font-semibold">Action required</h3>
        {!actions.length&&<p className="text-body">{rows.length?'No entry or exit signals to review.':'No tracked opportunities yet. Track a match from the Top 100 scan to monitor its entry and exit rules.'}</p>}
        {actions.map(({h,exit,series,state})=><a key={h.id} href={'#holding-'+h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 border-b border-line hover:bg-canvas">
          <strong className={state==='Sell'?'text-loss':'text-gain'}>{state}</strong><strong>{h.strategy.instrument}</strong><span>{h.strategy.name}</span><span className="text-body text-base13">{h.position?series.exit:series.entry}</span><span className="ml-auto text-chip text-primary">{barDate(exit??day)} →</span></a>)}
      </div>}
    {(!portfolio||tab==='Holdings')&&<>
      <div className="flex items-center flex-wrap gap-3"><h3 className="text-section font-semibold">Active holdings · {positions.length}</h3>{!portfolio&&<Link href="/portfolio/" className="ml-auto text-primary underline">Portfolio</Link>}</div>
      {positions.length?cards(positions):<p className="text-body">No purchases recorded. Use Mark as purchased after a simulated fill.</p>}
    </>}
    {!portfolio&&<><h3 className="text-section font-semibold">Tracked opportunities · {rows.length-positions.length}</h3>
      {cards(items.filter(i=>!i.h.position))}
      {positions.length===items.length&&<Link className="text-primary underline" href="/library/">Browse saved strategies</Link>}</>}
    {portfolio&&tab==='Closed positions'&&<div>{!closed.length?'No closed positions yet.':closed.map((t,i)=><div className="py-3 border-b border-line" key={i}><strong>{t.symbol}</strong> · {t.name} · {t.entry.qty} shares<p>{t.entry.date} at ₹{fmt(t.entry.price)} → {t.exit.date} at ₹{fmt(t.exit.price)} · P&amp;L ₹{fmt((t.exit.price-t.entry.price)*t.entry.qty)}</p></div>)}</div>}
    {portfolio&&tab==='Transaction history'&&<div>{!transactions.length?'No fills recorded.':transactions.map((t,i)=><div key={i} className="py-3 border-b border-line flex flex-wrap gap-3"><span>{t.date}</span><strong>{t.side} · {t.symbol}</strong><span>{t.name}</span><span className="ml-auto">{t.qty} × ₹{fmt(t.price)}</span></div>)}</div>}
  </section>
}
