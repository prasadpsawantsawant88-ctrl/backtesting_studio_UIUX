'use client';
import {useEffect,useState} from 'react';
import {Button,Input} from './ui';

type Point={day:string;left:number;right:number};
type History={
  first:string;last:string;symbol:string;count:number;issues:string[];fetched:string;
  close:number;adjusted:number;benchmark:string|null;
  analysis:null|{previous:Point;latest:Point;periods:number[];relationship:string;event:string|null}
};
const headers={'X-Studio':'local','Content-Type':'application/json'};
const money=(n:number)=>n.toLocaleString('en-IN',{style:'currency',currency:'INR'});

export function MarketHistory(){
  const [symbol,setSymbol]=useState('');
  const [left,setLeft]=useState('50'),[right,setRight]=useState('20');
  const [symbols,setSymbols]=useState<string[]>([]);
  const [data,setData]=useState<History|null>(null);
  const [busy,setBusy]=useState(false),[note,setNote]=useState('');
  useEffect(()=>{
    fetch('/market/symbols',{headers,cache:'no-store'}).then(r=>{
      if(!r.ok)throw Error();return r.json()
    }).then(setSymbols).catch(()=>setNote('Unable to list saved prices. Check the local server.'));
  },[]);
  function reset(){setData(null);setNote('')}
  async function run(update:boolean,full=false){
    reset();setBusy(true);
    try{
      const response=await fetch('/market/history',{method:'POST',headers,
        body:JSON.stringify({symbol,left:Number(left),right:Number(right),update,full})});
      const result=await response.json();
      if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'Check the ticker and both periods (2–500).');
      const h:History|null=result.data;
      if(!h){setNote('No local prices yet. Choose Download or refresh.');return}
      setData(h);setSymbols(old=>[h.symbol,...old.filter(s=>s!==h.symbol)]);
      setNote(update?result.processed+' rows checked, including any overlap.':'Saved prices · no download requested.');
    }catch(err){setNote((err instanceof Error?err.message:'Request failed.')+' You can open a previously saved copy with Read cache.')}
    finally{setBusy(false)}
  }
  const a=data?.analysis;
  return <details className="mb-4 border border-line rounded-card p-4">
    <summary className="cursor-pointer font-semibold text-section">NSE price history · local research</summary>
    <p className="mt-2 text-muted">Download up to ten years of daily prices from Yahoo Finance via yfinance for personal research. Today’s session is excluded. Only the ticker and market data requests go to the provider. This panel is separate from demo holdings.</p>
    <form onSubmit={e=>{e.preventDefault();void run(true)}} className="my-4 grid gap-4">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-3 min-w-0">
        <label>NSE symbol<Input required list="cached-tickers" placeholder="RELIANCE" value={symbol} onChange={e=>{reset();setSymbol(e.target.value)}}/></label>
        <datalist id="cached-tickers">{symbols.map(s=><option value={s} key={s}/>)}</datalist>
        <label>First SMA<Input type="number" required min="2" max="500" value={left} onChange={e=>{reset();setLeft(e.target.value)}}/></label>
        <label>Second SMA<Input type="number" required min="2" max="500" value={right} onChange={e=>{reset();setRight(e.target.value)}}/></label>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>Download or refresh</Button>
        <Button type="button" disabled={busy} onClick={()=>run(false)}>Read cache</Button>
        <Button type="button" disabled={busy} onClick={()=>run(true,true)}>Recheck full history</Button>
      </div>
    </form>
    <p role="status">{busy?'Checking price history…':note}</p>
    {data&&<div className="mt-4 grid gap-3 border-t border-line pt-4">
      <h3 className="font-semibold">{data.symbol} · {data.count.toLocaleString('en-IN')} observations</h3>
      <p>{data.first} to {data.last} · Close {money(data.close)} · Adjusted {money(data.adjusted)}</p>
      <p className="text-muted">Retrieved {new Date(data.fetched).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST · NIFTY reference ends {data.benchmark||'unknown'}. Reference dates may be incomplete.</p>
      {data.issues.map(i=><p key={i} className="text-warn">{i}</p>)}
      {a&&<>
        <h3 className="font-semibold">{a.event?a.event+' crossover':'No new crossover'} on {data.last}</h3>
        <p>Adjusted SMA {a.periods[0]} is {a.relationship==='equal'?'equal to':a.relationship} SMA {a.periods[1]}. Crossing above marks entry, below marks exit.</p>
        <div className="grid gap-3 sm:grid-cols-2">{[a.previous,a.latest].map(p=><div key={p.day} className="rounded-card border border-line p-3">
          <strong>{p.day}</strong><p>SMA {a.periods[0]} · {money(p.left)}</p><p>SMA {a.periods[1]} · {money(p.right)}</p>
        </div>)}</div>
      </>}
    </div>}
  </details>
}
