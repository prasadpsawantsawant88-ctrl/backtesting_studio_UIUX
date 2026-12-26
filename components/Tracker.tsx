'use client';
import {Icon} from './Icons';
import Link from 'next/link';
import {useEffect,useState,useMemo} from 'react';
import {api} from '@/lib/api';
import {barDate,latestBar,supported,evaluate} from '@/lib/signals';
import {useApp} from '@/lib/state';
import {Button,Input,Field} from './ui';
import {useBook,track,identity,update,snapshot,missed,removeFill,saleRow,fmt,money,LOOKBACK,rowProblem,lastClose,validFill,salesOf,totals,overlaps,storedText,startOver,type Watch} from '@/lib/portfolio';
import type {Strategy} from '@/lib/types';
import {Exposure} from './Exposure';
import {SignalExplain,shortDate} from './SignalExplain';
import {SignalHistory} from './SignalHistory';
import {companyNames} from '@/lib/companies';
import {sentence} from '@/lib/signals';
import {freshness} from '@/lib/freshness';

export function LibraryTrack({strategy,id}:{strategy:Strategy;id:string}){
  const {toast}=useApp();
  const {rows}=useBook();
  const found=rows.find(r=>identity(r.strategy)===identity(strategy));
  if(found)return <Link className="text-primary underline" href={'/#holding-'+found.id}>View on dashboard</Link>;
  if(!strategy.instrument)return null;
  if(!supported(strategy)||strategy.timeframe!=='1d')return <p className="text-chip text-muted basis-full">Dashboard tracking supports daily, long-only SMA, EMA, RSI and MACD rules without risk stops. Adjust a copy in the builder to track it.</p>;
  return <Button variant="primary" onClick={()=>{try{track({id:strategy.sourceRun||'library-'+id,strategy,since:latestBar(),...strategy.scanSnapshot});toast('Tracking on dashboard. No purchase recorded.')}catch(e:any){toast(e.message,'error')}}}>Track on dashboard</Button>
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
        setSaved(true);toast('Saved to the Strategy library. No position recorded.');return;
      }
      const duplicate=rows.find(h=>identity(h.strategy)===identity(r.strategy));
      if(duplicate){setExisting(duplicate.id);toast('Already tracked.');return}
      track({id,strategy:r.strategy,since:latestBar(),...scanSnapshot});
      toast('Tracking '+r.strategy.instrument+'. No purchase recorded.');
    }catch(e:any){toast(e.message,'error')}finally{setBusy(false)}
  }
  const item=rows.find(r=>r.id===id||r.id===existing);
  return <div className="grid gap-2 py-1 text-body text-base13">
    <div className="grid gap-3 grid-flow-col auto-cols-fr">
      {canTrack&&<div className="grid content-start gap-1">
        {item
          ? <Link className="flex items-center justify-center min-h-11 text-primary underline font-semibold" href={'/#holding-'+item.id}>View on dashboard</Link>
          : <Button variant="primary" disabled={busy} onClick={()=>act(false)}>Track on dashboard</Button>}
        <p className="text-muted max-sm:hidden">{item?'Tracking daily signals and indicators.':'Follow daily signals and indicator values.'}</p>
      </div>}
      <div className="grid content-start gap-1">
        {saved
          ? <Link className="flex items-center justify-center min-h-11 text-primary underline font-semibold" href="/library/">View in library</Link>
          : <Button disabled={busy} onClick={()=>act(true)}>Save to library</Button>}
        <p className="text-muted max-sm:hidden">{saved?'Saved for reuse.':'Keep the strategy for future backtests.'}</p>
      </div>
    </div>
    <p className="text-chip text-muted">{canTrack?'Saving and tracking are separate. Neither records a purchase.':'Dashboard tracking is available for supported daily strategies only.'}</p>
  </div>
}

function FillForm({h,close,day,price}:{h:Watch;close:()=>void;day:number;price?:number}){
  const [date,setDate]=useState(barDate(day)),[qty,setQty]=useState(String(h.position?.qty||1)),[value,setValue]=useState('');
  const [error,setError]=useState('');
  const side=h.position?'sale':'purchase';
  const {toast}=useApp();
  const data=useBook();
  const lastExit=salesOf(data,h).reduce((a,t)=>t.exit.date>a?t.exit.date:a,'2020-01-06');
  const n=Number(qty),v=Number(value),amount=n>0&&v>0?n*v:null;
  const gain=h.position&&amount!=null?(v-h.position.price)*n:null;
  return <form noValidate className="grid gap-3 bg-canvas p-3" onSubmit={e=>{
    e.preventDefault();
    try{update(h,h.position?'sell':'buy',{qty:n,price:v,date});toast('Simulated '+side+' recorded: '+n+' '+h.strategy.instrument+' at ₹'+fmt(v)+'.');close()}catch(e:any){setError(e.message)}
  }}>
    <strong>Record {side} · {h.strategy.instrument}</strong>
    <p className="text-base13">Record a completed demo fill only. No order will be sent.{price!=null&&' Demo close ₹'+fmt(price)+'.'}</p>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      <Field label="Fill date"><Input type="date" required min={h.position?.date||lastExit} max={barDate(day)} value={date} onChange={e=>setDate(e.target.value)}/></Field>
      <Field label="Shares"><Input type="number" required min="1" step="1" disabled={!!h.position} value={qty} onChange={e=>setQty(e.target.value)}/></Field>
      <Field label="Fill price (₹)"><Input type="number" required min="0.01" step="0.01" value={value} onChange={e=>setValue(e.target.value)}/></Field>
    </div>
    {amount!=null&&<p role="status" className="text-base13">{n} × {money(v)} = <strong>{money(amount)}</strong>{gain!=null&&<> · Realised {gain<0?'loss':'gain'} before fees <strong className={gain<0?'text-loss':'text-gain'}>{money(Math.abs(gain))}</strong></>}</p>}
    {error&&<p role="alert" className="text-loss">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button type="submit" variant="primary">Confirm {side}</Button><Button type="button" onClick={close}>Cancel</Button></div>
  </form>
}

function reveal(id:string){
  const card=document.getElementById(id);
  const details=card?.querySelector<HTMLDetailsElement>('details.evidence');
  if(details)details.open=true;
  card?.scrollIntoView({block:'start'});
}
function SignalBadge({state}:{state:string}){
  return <span role="status" className="signal-badge" data-signal={state}>
    <Icon name={state} size={16}/>{state}{state==='Buy'||state==='Sell'?' signal':''}
  </span>
}

const signalLabels:Record<string,string>={Sell:'Exit triggered',Buy:'Entry triggered',Hold:'Holding',Waiting:'Watching'};
function useNames(){
  const [names,setNames]=useState<Record<string,string>>({});
  useEffect(()=>{companyNames().then(setNames)},[]);
  return names;
}

function HoldingCard({item:h,day,available,portfolio,company}:{item:Watch;day:number;available:boolean;portfolio:boolean;company?:string}){
  const [future,setFuture]=useState<number|null>(null);
  const [form,setForm]=useState(false);
  const [open,setOpen]=useState(false);
  const {toast,setAsset,setStrategy}=useApp();
  const {series,now,exit,state,since,reentry}=useMemo(()=>snapshot(h,future??day),[h,future,day]);
  const p=h.position;
  const pnl=p?(now.close-p.price)*p.qty:0;
  const side=p?'exit':'entry';
  // Explain the close that decides the status: the trigger for a pending exit, otherwise the latest.
  const why=useMemo(()=>series.explain(side,exit??now.day),[series,side,exit,now.day]);
  const other=useMemo(()=>series.explain(p?'entry':'exit',now.day),[series,p,now.day]);
  const deciding=why.conditions.find(c=>c.met===why.met)??why.conditions[0];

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
    try{update(h,action);if(action==='remove')toast('Stopped tracking '+h.strategy.instrument+'.')}catch(e:any){toast(e.message,'error')}
  }
  return <article id={'holding-'+h.id} className="border border-line rounded-card p-4 grid grid-cols-1 content-start gap-3 min-w-0 scroll-mt-4">
    <div className="flex flex-wrap justify-between gap-2">
      <div><h3 className="font-semibold text-section">{h.strategy.instrument}</h3><p className="text-base13 text-muted">{company?company+' · ':''}{h.strategy.name} · Daily</p></div>
      <SignalBadge state={state}/>
    </div>
    {future!=null&&<p className="text-warn font-semibold">Scenario preview · {barDate(future)} · No changes saved</p>}
    {h.legacy&&<div className="text-base13">Previously auto-tracked. Confirm a purchase below or <button className="underline" onClick={()=>change('review')}>keep as watch only</button>.</div>}
    {p?<div className="text-base13"><p>{p.qty} shares at {money(p.price)} · {p.date} · {now.day-h.since} sessions elapsed</p>
      <p>Demo close {money(now.close)} · Open P&amp;L <strong className={pnl>=0?'text-gain':'text-loss'}>{money(pnl)} ({fmt((now.close/p.price-1)*100)}%)</strong></p></div>:<p className="text-base13">No position · Demo close {money(now.close)}</p>}
    <p className="text-base13"><strong>{exit!=null?'Exit triggered '+barDate(exit):state==='Buy'?(since!<now.day?'Entry still true · first met '+barDate(since!):'Entry triggered '+barDate(now.day)):p?'Exit not triggered':'Entry not triggered'}</strong> · {p?series.exit:series.entry}</p>
    <p className="text-base13 text-muted">{sentence(deciding,why.day)}</p>
    {!p&&now.sell&&<p className="text-base13">Exit rule is met at this close. No holding is recorded, so there is nothing to sell.</p>}
    {reentry!=null&&<p className="text-base13 text-warn">The entry rule matched again on {barDate(reentry)}, after this exit. The {barDate(exit!)} exit stays listed while you hold the position.</p>}
    <details className="evidence text-base13" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer min-h-11 flex flex-wrap items-center gap-x-2 border-t border-line">
      <span className="font-semibold text-primary">{open?'Hide':'Show'} why, values and rules</span>
    </summary>
    <div className="grid grid-cols-1 gap-3 pt-1">
    <p className="text-chip text-muted">{h.trackedSince!=null?'Tracked since '+barDate(h.trackedSince):'Monitored since '+barDate(h.since)} · Evaluated at the {barDate(now.day)} close</p>
    <SignalExplain data={why}/>
    {exit!=null&&exit<now.day&&<details><summary className="cursor-pointer min-h-11 flex items-center text-primary">Exit rule at the latest close</summary><SignalExplain data={series.explain('exit',now.day)}/></details>}
    <details><summary className="cursor-pointer min-h-11 flex items-center text-primary">{p?'Entry':'Exit'} rule: {p?series.entry:series.exit}</summary><SignalExplain data={other}/></details>
    {h.cagr!=null&&<p className="text-chip text-muted">Historical sample backtest, not a current signal · CAGR {fmt(h.cagr)}% · Sharpe {fmt(h.sharpe)} · Max DD {fmt(h.drawdown)}%</p>}
    </div>
    </details>
    {future==null&&(state==='Buy'||state==='Sell')&&<Link className="text-primary text-base13 underline" href={portfolio?'/#actions':'#actions'}>{h.reviewedDay===day?'Reviewed · Return to review':'Return to pending review'}</Link>}
    {form?<FillForm h={h} day={day} price={now.close} close={()=>setForm(false)}/>:<div className="flex flex-wrap items-center gap-3 text-base13">
      {future!=null?<Button onClick={()=>setFuture(null)}>Return to latest</Button>:<>
        <Button variant="primary" onClick={()=>setForm(true)}>{p?'Mark sold':'Mark as purchased'}</Button>
        {(state==='Hold'||state==='Waiting')&&<Button onClick={simulate}>{p?'Preview next exit':'Preview next entry'}</Button>}
        {available&&<Link className="text-primary underline" href={'/results/?id='+h.id+(h.scan?'&scan='+h.scan:'')}>Results</Link>}
        <Link className="text-primary underline" href="/builder/" onClick={()=>{setAsset(null);setStrategy(structuredClone(h.strategy))}}>Open in builder</Link>
        {!p&&<button className="text-muted underline" onClick={()=>change('remove')}>Stop tracking</button>}
      </>}
    </div>}
  </article>
}

// A strategy that cannot be evaluated gets no signal, only the facts that are still known and ways out.
function BrokenCard({item:h,reason,day}:{item:Watch;reason:string;day:number}){
  const [form,setForm]=useState(false);
  const {toast}=useApp();
  const p=h.position,readable=validFill(p),close=lastClose(h,day);
  const symbol=String(h.strategy.instrument??'Unknown company');
  function act(){
    try{
      if(p){if(confirm('Remove the unreadable purchase record for '+symbol+'? A note of it is kept under Removed entries.'))removeFill({id:h.id})}
      else if(confirm('Stop tracking '+symbol+'? Past transactions are kept.')){update(h,'remove');toast('Stopped tracking '+symbol+'.')}
    }catch(e:any){toast(e.message,'error')}
  }
  return <article id={'holding-'+h.id} className="border border-line rounded-card p-4 grid grid-cols-1 gap-2 min-w-0 scroll-mt-4 text-base13">
    <h4 className="font-semibold">{symbol} · {String(h.strategy.name??'Unnamed strategy')}</h4>
    <p className="text-warn">No signal: {reason}</p>
    {readable&&<p>Holding: {p!.qty} shares at {money(p!.price)} · {p!.date}{close!=null?' · demo close ₹'+fmt(close)+'. Watch this exit yourself.':'. No price is available, so it is left out of current value.'}</p>}
    <details><summary className="cursor-pointer min-h-11 flex items-center text-primary">Show saved settings</summary><pre className="text-code whitespace-pre-wrap [overflow-wrap:anywhere] bg-canvas p-2 max-h-64 overflow-auto">{JSON.stringify(h.strategy,null,2)}</pre></details>
    {form?<FillForm h={h} day={day} price={close} close={()=>setForm(false)}/>:<div className="flex flex-wrap gap-3 items-center">
      {readable&&<Button variant="primary" onClick={()=>setForm(true)}>Mark sold</Button>}
      {!readable&&<Button onClick={act}>{p?'Remove purchase record':'Stop tracking'}</Button>}
      <Link className="text-primary underline min-h-11 flex items-center" href="/builder/">Build a replacement</Link>
    </div>}
  </article>
}

export function Tracker({portfolio=false}:{portfolio?:boolean}){
  const data=useBook();
  const {rows,closed,removed=[],unread,corrupt}=data;
  const [day,setDay]=useState(latestBar);
  const [runs,setRuns]=useState<string[]>([]);
  const [tab,setTab]=useState('Holdings');
  const names=useNames();
  const [saved,setSaved]=useState<number>();
  const [checked,setChecked]=useState('');
  useEffect(()=>{
    if(new URLSearchParams(location.search).get('tab')==='history')setTab('Signal history');
    api('/api/strategies').then(list=>setSaved(list.length)).catch(()=>{});
    api('/api/backtests').then(list=>setRuns(list.map((r:any)=>r.id)));
    const refresh=()=>setDay(latestBar());
    refresh();window.addEventListener('focus',refresh);
    const timer=setInterval(refresh,60000);
    return ()=>{window.removeEventListener('focus',refresh);clearInterval(timer)}
  },[]);
  // Each strategy is evaluated on its own, so one bad record cannot take down the page.
  const {items,broken}=useMemo(()=>{
    const items:({h:Watch}&ReturnType<typeof snapshot>)[]=[],broken:{h:Watch;reason:string}[]=[];
    for(const h of rows){
      try{
        const reason=rowProblem(h);
        if(reason)broken.push({h,reason});
        else items.push({h,...snapshot(h,day)});
      }catch{broken.push({h,reason:'These rules could not be calculated.'})}
    }
    return {items,broken};
  },[rows,day]);
  useEffect(()=>{setChecked(new Date().toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}))},[items]);
  // Demo prices always reach the latest close. A real feed would pass the date of its newest bar here.
  const status=freshness({dataDay:day,expectedDay:day,total:rows.length,evaluated:items.length});
  const holdings=useMemo(()=>rows.filter(h=>validFill(h.position)).map(h=>({h,close:lastClose(h,day)})),[rows,day]);
  const positions=items.filter(i=>i.h.position);
  const sum=totals(holdings.map(({h,close})=>({qty:h.position!.qty,price:h.position!.price,close})),closed);
  const actions=(status.usable?items:[]).filter(i=>i.state==='Buy'||i.state==='Sell').sort((a,b)=>Number(b.state==='Sell')-Number(a.state==='Sell'));
  // A fill can be removed only if it is the newest one for a strategy that is still tracked.
  const latestSale=closed.map((t,i)=>{const row=saleRow({rows,closed},t);return row&&!row.position&&closed.findIndex(x=>saleRow({rows,closed},x)?.id===row.id)===i?i:undefined});
  const transactions=[...closed.flatMap((t,i)=>{const id=saleRow({rows,closed},t)?.id;return [{id,symbol:t.symbol,name:t.name,side:'Sell',...t.exit,undo:latestSale[i]!=null?{sale:i}:undefined},{id,symbol:t.symbol,name:t.name,side:'Buy',...t.entry,undo:undefined}]}),...holdings.map(({h})=>({id:h.id,symbol:String(h.strategy.instrument??'Unknown company'),name:String(h.strategy.name??'Unnamed strategy'),side:'Buy',date:h.position!.date,qty:h.position!.qty,price:h.position!.price,undo:{id:h.id}}))].sort((a,b)=>b.date.localeCompare(a.date));
  const pending=actions.filter(i=>i.h.reviewedDay!==day);
  const changes=useMemo(()=>items.flatMap(({h})=>{try{const m=missed(h,day);return m?[{h,...m}]:[]}catch{return []}}).sort((a,b)=>b.day-a.day),[items,day]);
  const [cleared,setCleared]=useState<{h:Watch;prev?:number}[]>([]);
  const [filter,setFilter]=useState('All');
  const [query,setQuery]=useState('');
  const [side,setSide]=useState('All'),[from,setFrom]=useState(''),[to,setTo]=useState('');
  const matches=(symbol:string,name:string)=>(symbol+' '+name).toLowerCase().includes(query.trim().toLowerCase());
  const visible=items.filter(({h,state})=>matches(h.strategy.instrument,h.strategy.name)&&(portfolio||filter==='All'||filter===state));
  const held=visible.filter(i=>i.h.position).sort((a,b)=>Number(b.state==='Sell')-Number(a.state==='Sell'));
  const watching=visible.filter(i=>!i.h.position).sort((a,b)=>Number(b.state==='Buy')-Number(a.state==='Buy'));
  const history=transactions.filter(t=>matches(t.symbol,t.name)&&(side==='All'||t.side===side)&&(!from||t.date>=from)&&(!to||t.date<=to));
  const sold=closed.filter(t=>matches(t.symbol,t.name));
  const reset=()=>{setQuery('');setFilter('All');setSide('All');setFrom('');setTo('')};
  const {toast}=useApp();
  function remove(t:{side:string;symbol?:string;qty:number;price:number;undo?:{id:string}|{sale:number}}){
    if(!t.undo||!confirm('Remove this '+(t.side==='Buy'?'purchase':'sale')+' of '+t.qty+' '+t.symbol+' at ₹'+fmt(t.price)+'? '+(t.side==='Buy'?'The holding is removed.':'The holding is reopened.')))return;
    try{removeFill(t.undo);toast('Entry removed. You can record it again from the dashboard.')}
    catch(e:any){toast(e.message,'error')}
  }
  function review(h:Watch){
    try{update(h,h.reviewedDay===day?'reopen':'acknowledge',undefined,day)}
    catch(e:any){toast(e.message,'error')}
  }

  function show(id:string){
    reset();
    requestAnimationFrame(()=>reveal('holding-'+id));
  }
  function clear(list:Watch[]){
    try{
      list.forEach(h=>update(h,'seen',undefined,day-1));
      setCleared(list.map(h=>({h,prev:h.seenDay})));
    }catch(e:any){toast(e.message,'error')}
  }
  function undoClear(){
    try{cleared.forEach(({h,prev})=>update(h,'seen',undefined,prev));setCleared([])}
    catch(e:any){toast(e.message,'error')}
  }

  useEffect(()=>{
    if(rows.length&&location.hash.startsWith('#holding-')){
      reveal(location.hash.slice(1));
    }
  },[rows.length]);
  const cards=(list:typeof items)=><div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{list.map(({h})=><HoldingCard key={h.id+day+!!h.position} item={h} day={day} company={names[h.strategy.instrument as string]} portfolio={portfolio} available={runs.includes(h.id)}/>)}</div>;
  const kpis=[
    ['Invested',money(sum.invested),holdings.length+(holdings.length===1?' open position':' open positions'),null],
    ['Current value',money(sum.value),sum.unpriced?sum.unpriced+' without a price, left out':'At simulated close',null],
    ['Open P&L',money(sum.open),sum.openPct!=null?fmt(sum.openPct)+'% on cost':'No holdings',sum.open],
    ['Realized P&L',money(sum.realised),closed.length+(closed.length===1?' closed position':' closed positions'),sum.realised],
    ['Total P&L',money(sum.total),'Open plus realized, before fees',sum.total]
  ] as const;
  function jump(id:string,state?:string){
    if(state){setFilter(state);setQuery('')}
    requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'start'}));
  }
  const exits=pending.filter(i=>i.state==='Sell').length;
  const fresh=pending.filter(i=>i.state==='Buy'&&i.since===day).length;
  const older=pending.filter(i=>i.state==='Buy'&&i.since!==day).length;
  const count=(state:string)=>items.filter(i=>i.state===state).length;
  const summary:[string,number,string,()=>void][]=[
    ['Exits to review',exits,'text-loss',()=>jump('actions')],
    ['New entries',fresh,'text-gain',()=>jump('actions')],
    ...(older?[['Entries still true',older,'',()=>jump('actions')] as [string,number,string,()=>void]]:[]),
    ['Missed signals',changes.length,'text-warn',()=>jump(changes.length?'missed':'actions')],
    ['Holding, no exit',count('Hold'),'',()=>jump('tracked','Hold')],
    ['Watching, no entry',count('Waiting'),'',()=>jump('tracked','Waiting')],
    ['Cannot evaluate',broken.length,'text-warn',()=>jump(broken.length?'broken':'tracked')]
  ];
  const unable=broken.length>0&&<div id="broken" className="grid gap-3 scroll-mt-4" aria-label="Unable to evaluate">
    <h3 className="font-semibold">Unable to evaluate · {broken.length}</h3>
    {broken.map(({h,reason})=><BrokenCard key={h.id} item={h} reason={reason} day={day}/>)}
  </div>;
  return <section className="p-4 lg:p-6 grid grid-cols-1 gap-5 [&:not(:last-child)]:border-b border-line [overflow-wrap:anywhere]">
    <div className="flex flex-wrap gap-3 justify-between items-center">
      <div><h2 className="text-section font-semibold">{portfolio?'Portfolio overview':'After-market review'}</h2>
      <p className="text-chip text-muted">Simulated close {barDate(day)} · Updates at 4 pm IST on weekdays · No live prices or orders</p>
      <p className={'text-chip '+(status.level==='ok'||status.level==='empty'?'text-muted':'text-warn font-semibold')} role="status">{status.text}{rows.length>0&&checked?' at '+checked:''}</p></div>
      <nav aria-label="Related pages" className="flex flex-wrap gap-3 text-base13 text-primary underline">
        <Link href={portfolio?'/':'/portfolio/'}>{portfolio?'Dashboard':'Portfolio'}</Link>
        <Link href="/library/">Strategy library</Link><Link href="/universe/">Top 100 scan</Link>
      </nav>
    </div>
    {corrupt&&<div role="alert" className="border border-line rounded-card p-4 grid gap-2 text-base13">
      <strong className="text-loss">Your saved portfolio could not be read</strong>
      <p>Nothing has been changed or deleted. Download a copy before doing anything else.</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([storedText()],{type:'text/plain'}));a.download='backtesting-studio-portfolio-copy.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}}>Download a copy</Button>
        <Button onClick={()=>{if(confirm('Start an empty portfolio? A copy of the unreadable data stays in this browser.'))startOver()}}>Start an empty portfolio</Button>
      </div>
    </div>}
    {unread&&<p role="alert" className="text-base13 text-warn">{unread.rows.length+unread.closed.length} saved {unread.rows.length+unread.closed.length===1?'record is':'records are'} incomplete and not shown or counted. {unread.rows.length+unread.closed.length===1?'It is':'They are'} still stored.</p>}
    {portfolio&&overlaps(data).map(text=><p key={text} role="alert" className="text-base13 text-warn">{text} Check Transaction history.</p>)}
    {portfolio?<>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{kpis.map(([key,value,hint,signed])=>
        <div key={key} className="border border-line p-3 rounded-card max-lg:last:col-span-2">
          <div className="text-base13">{key}</div>
          <strong className={'block text-lg num '+(signed==null||signed===0?'':signed<0?'text-loss':'text-gain')}>{value}</strong>
          <div className="text-chip text-muted">{hint}</div>
        </div>)}</div>
      <p className="text-chip text-muted">Totals include all recorded fills before fees. Each tracked strategy is counted separately.</p>
      {positions.some(i=>i.state==='Sell')&&<Link className="underline text-loss" href="/#actions">Review triggered exits on the dashboard →</Link>}
      {unable}
      <div className="flex flex-wrap gap-2">{['Holdings','Breakdown','Signal history','Closed positions','Transaction history'].map(t=><Button key={t} aria-pressed={tab===t} variant={tab===t?'primary':'secondary'} onClick={()=>{setTab(t);reset()}}>{t}</Button>)}</div>
    </>:<>
      {rows.length>0&&<div className="grid gap-2">
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">{summary.map(([label,n,tone,go])=><li key={label} className="grid">
          <button onClick={go} className="signal-tile border border-line rounded-card px-3 py-2 text-left hover:border-primary">
            <strong className={'block text-lg num '+(n?tone:'text-muted')}>{n}</strong><span className="text-chip">{label}</span>
          </button></li>)}</ul>
        <p className="text-base13">{holdings.length?<>Holdings value {money(sum.value)} · open P&amp;L <strong className={'num '+(sum.open<0?'text-loss':'text-gain')}>{money(sum.open)}</strong> · </>:'No purchases recorded · '}<Link className="text-primary underline" href="/portfolio/">Portfolio</Link></p>
        <p className="text-chip text-muted">{saved!=null&&saved+' saved in library · '}{rows.length} tracked · {holdings.length} held · {closed.length} closed. Tracking a strategy does not record a purchase.</p>
      </div>}
      <div id="actions" className="border border-line rounded-card bg-canvas p-4 grid grid-cols-1 gap-2 scroll-mt-6">
        <div className="flex flex-wrap gap-2 justify-between items-center">
          <h3 className="text-section font-semibold" aria-live="polite">Pending review · {pending.length}</h3>
          {!!actions.length&&<span className="text-base13">{actions.length-pending.length} of {actions.length} reviewed</span>}
        </div>
        {!rows.length?<div className="grid gap-2 text-base13">
          <p>Track a strategy to see daily indicators here. Record a purchase separately after a simulated fill.</p>
          <Link className="text-primary underline" href="/universe/">Find matches in the Top 100 scan →</Link>
        </div>:!actions.length?<p>No entry or exit signals at this close{broken.length?' among the strategies that could be evaluated':''}.</p>:<>
          <p className="text-base13 text-muted">Reviewing a signal leaves positions unchanged. Unresolved exits return at the next close.</p>
          {!pending.length&&<p>All signals reviewed for this close.</p>}
          {[...pending,...actions.filter(i=>i.h.reviewedDay===day)].map(({h,exit,series,state,since})=>{
            const done=h.reviewedDay===day;
            return <div key={h.id} className="flex flex-wrap gap-3 items-center border-t border-line py-2 text-base13">
              <div className="w-full sm:w-auto sm:flex-1 min-w-0">
                <SignalBadge state={state}/> · <strong>{h.strategy.instrument}</strong> · {h.strategy.name}
                <p>{h.position?series.exit:series.entry} · {barDate(exit??day)}</p>
                {since!=null&&since<day&&<p className="text-muted">Not new: true since {barDate(since)}</p>}
                {exit!=null&&exit<day&&<p className="text-warn">Triggered {day-exit} simulated {day-exit===1?'session':'sessions'} ago · Position still open</p>}
              </div>
              <button className="text-primary underline" onClick={()=>show(h.id)}>See indicators</button>
              {done&&<span className="text-muted">Reviewed</span>}
              <Button onClick={()=>review(h)}>{done?'Undo review':'Mark reviewed'}</Button>
            </div>
          })}
        </>}
        {changes.length>0&&<div id="missed" className="border-t border-line pt-3 grid gap-2 text-base13 scroll-mt-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h4 className="font-semibold">Earlier signals you have not cleared · {changes.length}</h4>
            <Button onClick={()=>clear(changes.map(c=>c.h))}>Clear all</Button>
          </div>
          <p className="text-chip text-muted">From the last {LOOKBACK} simulated sessions, for strategies with no recorded holding. These are past events, not new signals.</p>
          {changes.map(c=><div key={c.h.id} className="flex flex-wrap items-center gap-3 border-t border-line py-2">
            <div className="flex-1 min-w-[180px]">
              <strong>{c.h.strategy.instrument}</strong> · {c.h.strategy.name}
              <p>{c.kind==='entry'?'Entry':'Exit'} rule met {barDate(c.day)} · demo close {money(c.close)}, latest {money(c.latest)}</p>
              <p className={c.reversed!=null?'text-warn':'text-muted'}>{c.kind==='exit'?'No holding recorded, so there was nothing to sell.':c.reversed!=null?'Reversed: exit rule met '+barDate(c.reversed)+'.':'No exit signal since.'}{c.others>0?' '+c.others+' other '+(c.others===1?'event':'events')+' in this period.':''}</p>
            </div>
            <button className="text-primary underline min-h-11" onClick={()=>show(c.h.id)} aria-label={'See indicators for '+c.h.strategy.instrument+' '+c.h.strategy.name}>See indicators</button>
            <Button onClick={()=>clear([c.h])} aria-label={'Clear earlier signals for '+c.h.strategy.instrument+' '+c.h.strategy.name}>Clear</Button>
          </div>)}
        </div>}
        {rows.length>0&&<Link className="text-primary underline text-base13 min-h-11 flex items-center" href="/portfolio/?tab=history">All signal history</Link>}
        {cleared.length>0&&<p role="status" className="text-base13">Earlier signals cleared. <button className="text-primary underline min-h-11" onClick={undoClear}>Undo</button></p>}
      </div>
      {unable}
      <div id="tracked" className="flex justify-between items-center gap-3 flex-wrap scroll-mt-4">
        <h3 className="font-semibold">Tracked strategies · {rows.length}{filter!=='All'&&' · showing '+signalLabels[filter].toLowerCase()}</h3>
        <button className="text-primary underline text-base13 min-h-11" onClick={reset}>Show all</button>
      </div>
    </>}
    {(portfolio||rows.length>0)&&<Input type="search" aria-label="Search portfolio and strategies" placeholder="Search by symbol or strategy" value={query} onChange={e=>setQuery(e.target.value)}/>}
    {(!portfolio||tab==='Holdings')&&<>
      {held.length>0&&<><h3 className="font-semibold">Active holdings · {held.length}</h3>{cards(held)}</>}
      {portfolio&&!holdings.length&&<p>No purchases recorded. <Link className="text-primary underline" href="/">Open tracked strategies</Link> to record a simulated fill.</p>}
      {!portfolio&&watching.length>0&&<><h3 className="font-semibold">Tracked opportunities · {watching.length}</h3>{cards(watching)}</>}
      {(portfolio?positions.length>0&&!held.length:items.length>0&&!visible.length)&&<p>No matches. <button className="underline text-primary" onClick={reset}>Reset filters</button></p>}
    </>}
    {portfolio&&tab==='Signal history'&&<SignalHistory items={status.usable?items:[]} day={day} names={names} matches={matches} show={id=>{setTab('Holdings');reset();requestAnimationFrame(()=>requestAnimationFrame(()=>{if(document.getElementById('holding-'+id))reveal('holding-'+id);else location.href='/#holding-'+id}))}}/>}
    {portfolio&&tab==='Breakdown'&&<Exposure runs={runs} matches={matches} reset={reset}
      tracked={rows.map(h=>({id:h.id,symbol:h.strategy.instrument as string,name:h.strategy.name,scan:h.scan}))}
      open={holdings.flatMap(({h,close})=>close==null?[]:[{id:h.id,symbol:h.strategy.instrument as string,name:String(h.strategy.name??'Unnamed strategy'),qty:h.position!.qty,cost:h.position!.price,price:close}])}
      trades={closed.map(t=>({id:t.id,symbol:t.symbol,name:t.name,qty:t.entry.qty,cost:t.entry.price,price:t.exit.price}))}/>}
    {portfolio&&tab==='Closed positions'&&<div>{!sold.length?(closed.length?'No matching closed positions.':'No closed positions yet.'):sold.map((t,i)=>{
      const gain=(t.exit.price-t.entry.price)*t.entry.qty;
      return <div className="py-3 border-b border-line" key={i}><strong>{t.symbol}</strong> · {t.name} · {t.entry.qty} shares
      <p>{t.entry.date} at {money(t.entry.price)} → {t.exit.date} at {money(t.exit.price)}</p>
      <strong className={gain<0?'text-loss':'text-body'}>P&amp;L {money(gain)} · {fmt((t.exit.price/t.entry.price-1)*100)}%</strong></div>
    })}</div>}
    {portfolio&&tab==='Transaction history'&&<div>
      {transactions.length>0&&<div className="grid gap-3 mb-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex gap-2" role="group" aria-label="Entry type">{['All','Buy','Sell'].map(v=><Button key={v} aria-pressed={side===v} variant={side===v?'primary':'secondary'} onClick={()=>setSide(v)}>{v==='All'?'All':v+'s'}</Button>)}</div>
          <div className="grid grid-cols-2 gap-3 w-full sm:w-auto">
            <Field label="From"><Input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></Field>
            <Field label="To"><Input type="date" value={to} onChange={e=>setTo(e.target.value)}/></Field>
          </div>
        </div>
        <p className="text-chip text-muted" role="status">{history.length} of {transactions.length} {transactions.length===1?'entry':'entries'}{(side!=='All'||from||to||query)&&<> · <button className="text-primary underline min-h-11" onClick={reset}>Reset filters</button></>}</p>
        <p className="text-chip text-muted">To correct a mistake, remove the newest entry for a strategy and record it again.</p>
      </div>}
      {!history.length?<p>{!transactions.length?'No fills recorded.':from&&to&&from>to?'The From date is after the To date.':'No matching transactions.'}</p>:
      history.map((t,i)=><div key={i} className="py-3 border-b border-line flex flex-wrap items-center gap-3"><span>{t.date}</span><strong>{t.side} · {t.symbol}</strong><span>{t.name}</span>
        <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap items-center justify-end gap-2"><span className="mr-auto max-sm:text-base13">{t.qty} × {money(t.price)} = {money(t.qty*t.price)}</span>
          {t.id?<Link className="text-primary underline min-h-11 min-w-11 flex items-center justify-center" href={'/#holding-'+t.id} aria-label={'View '+t.symbol+' '+t.name+' on dashboard'}>View</Link>:<span className="text-muted text-base13">No longer tracked</span>}
          {t.undo&&<Button onClick={()=>remove(t)} aria-label={'Remove '+t.side.toLowerCase()+' of '+t.symbol+' on '+t.date}>Remove</Button>}</div></div>)}
      {removed.length>0&&<details className="mt-3 text-base13"><summary className="cursor-pointer min-h-11">Removed entries · {removed.length}</summary>
        {removed.map((t,i)=><p key={i} className="py-1 text-muted">{t.side} · {t.symbol} · {t.qty} × {money(t.price)} dated {t.date}, removed {t.removedOn.slice(0,10)}</p>)}</details>}
    </div>}
  </section>
}
