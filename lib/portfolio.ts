import {workspace} from "@/lib/workspace";
import {useEffect,useState} from 'react';
import {barDate,demoCloses,entrySince,evaluate,latestBar,missedEvents,problem} from './signals';
import {applyFill,applyRemoveFill,identity,parseBook,serialise,validFill,type Book,type Fill,type Watch} from './ledger';
import type {Strategy} from './types';
export * from './ledger';

const key='preview.portfolio.v2',event='portfolio-change';
export function book():Book{
  const data=workspace.getItem(key);
  if(data)return parseBook(data,latestBar());
  const old=JSON.parse(workspace.getItem('preview.tracked.v1')||'[]');
  // The old preview automatically assumed ownership and recorded no fills.
  return parseBook(JSON.stringify({rows:old.map((h:any)=>({...h,position:undefined,legacy:!!h?.held})),closed:[]}),latestBar());
}
function commit(value:Book){
  workspace.setItem(key,serialise(value));
  window.dispatchEvent(new Event(event));
}
export type Loaded=Book&{corrupt?:boolean};
export function useBook(){
  const [data,setData]=useState<Loaded>({rows:[],closed:[]});
  useEffect(()=>{
    // Unreadable storage is left exactly as it is until the person decides what to do.
    const refresh=()=>{try{setData(book())}catch{setData({rows:[],closed:[],corrupt:true})}};
    refresh();window.addEventListener(event,refresh);window.addEventListener('storage',refresh);
    return ()=>{window.removeEventListener(event,refresh);window.removeEventListener('storage',refresh)}
  },[]);
  return data;
}
export function storedText(){return workspace.getItem(key)??workspace.getItem('preview.tracked.v1')??''}
/** Keeps a copy of the unreadable text before starting an empty portfolio. */
export function startOver(){
  workspace.setItem(key+'.unreadable.'+Date.now(),storedText());
  commit({rows:[],closed:[]});
}
/** Why this tracked item cannot be evaluated, or null. */
export function rowProblem(h:Watch){
  const s=h.strategy;
  if(typeof s.instrument!=='string'||!s.instrument)return 'The company symbol is missing.';
  if(h.position&&!validFill(h.position))return 'The recorded purchase has a missing or invalid date, quantity or price.';
  if(s.timeframe!=='1d')return 'Only daily strategies can be evaluated here.';
  return problem(s);
}
export function lastClose(h:Watch,day:number){
  return typeof h.strategy.instrument==='string'&&h.strategy.instrument?demoCloses(h.strategy.instrument,day,day)[0]:undefined;
}
export function track(w:Watch){
  const data=book(),reason=rowProblem(w);
  if(reason)throw Error(reason);
  if(data.rows.some(x=>identity(x.strategy)===identity(w.strategy)))throw Error('Already tracked on the dashboard.');
  commit({...data,rows:[{...w,trackedSince:w.since},...data.rows]});
}
export function update(w:Watch,action:'remove'|'review'|'buy'|'sell'|'acknowledge'|'reopen'|'seen',fill?:Fill,day?:number){
  const data=book(),row=data.rows.find(x=>x.id===w.id);
  if(!row||JSON.stringify(row.position)!==JSON.stringify(w.position))throw Error('This holding changed, perhaps in another tab. Check it and try again.');
  if(action==='acknowledge'||action==='reopen'){
    if(day!==latestBar())throw Error('A new close is available. Refresh your signals.');
    row.acked=(row.acked??[]).filter(d=>d!==day).slice(-59);
    if(action==='acknowledge'){row.reviewedDay=day;row.acked.push(day!)}
    else delete row.reviewedDay;
  }else if(action==='seen'){
    if(day==null)delete row.seenDay;else row.seenDay=day;
  }else if(action==='remove'){
    if(row.position)throw Error('Record a sale before removing this holding.');
    data.rows=data.rows.filter(x=>x.id!==row.id);
  }else if(action==='review')row.legacy=false;
  else{
    if(!fill)throw Error('Enter the fill details.');
    applyFill(data,row,action,fill,latestBar());
  }
  commit(data);
}
export function removeFill(target:{id:string}|{sale:number}){
  const data=book();
  applyRemoveFill(data,target,latestBar(),new Date().toISOString());
  commit(data);
}
export function snapshot(h:Watch,day:number){
  const start=Math.min(day,h.since);
  const series=evaluate(h.strategy,start,day);
  const now=series.bar(day);
  let exit:number|undefined;
  if(h.position)for(let i=start;i<=day;i++){
    if(series.bar(i).sell){exit=i;break}
  }
  const state=h.position?(exit!=null?'Sell':'Hold'):now.buy&&!now.sell?'Buy':'Waiting';
  const since=state==='Buy'?entrySince(series,day):undefined;
  let reentry:number|undefined;
  if(exit!=null)for(let i=exit+1;i<=day;i++){const b=series.bar(i);if(b.buy&&!b.sell){reentry=i;break}}
  return {series,now,exit,state,since,reentry};
}
export const LOOKBACK=60;
// Signals that fired between visits on watch-only items. Holdings keep their exit pending instead.
export function missed(h:Watch,day:number){
  if(h.position)return null;
  const after=Math.max(h.since,h.seenDay??0,day-LOOKBACK-1);
  if(after>=day-1)return null;
  const series=evaluate(h.strategy,after,day);
  // A run that is still true today is already listed as today's signal.
  const bar=series.bar(day),current=bar.buy&&!bar.sell?entrySince(series,day):day+1;
  const events=missedEvents(series,after,day,h.acked).filter(e=>e.kind!=='entry'||e.day<current);
  if(!events.length)return null;
  const event=[...events].reverse().find(e=>e.kind==='entry')??events[events.length-1];
  let reversed:number|undefined;
  if(event.kind==='entry')for(let i=event.day+1;i<=day;i++)if(series.bar(i).sell){reversed=i;break}
  return {...event,reversed,others:events.length-1,close:series.bar(event.day).close,latest:series.bar(day).close};
}
export const fmt=(n?:number)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const money=(n?:number)=>n==null||!Number.isFinite(n)?'—':(n<0?'−\u2060₹':'₹')+fmt(Math.abs(n));
