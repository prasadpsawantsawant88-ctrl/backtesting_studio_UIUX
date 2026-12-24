import {useEffect,useState} from 'react';
import {barDate,entrySince,evaluate,latestBar,missedEvents,supported} from './signals';
import type {Strategy} from './types';

export type Fill={date:string;price:number;qty:number};
export type Watch={id:string;scan?:string;strategy:Strategy;since:number;reviewedDay?:number;acked?:number[];seenDay?:number;legacy?:boolean;position?:Fill;cagr?:number;sharpe?:number;drawdown?:number};
type Closed={id?:string;symbol:string;name:string;entry:Fill;exit:Fill};
export type Removed=Fill&{symbol:string;name:string;side:'Buy'|'Sell';removedOn:string};
type Book={rows:Watch[];closed:Closed[];removed?:Removed[]};
const key='preview.portfolio.v2',event='portfolio-change';
export function book():Book{
  const data=localStorage.getItem(key);
  if(data)return JSON.parse(data);
  const old=JSON.parse(localStorage.getItem('preview.tracked.v1')||'[]');
  // The old preview automatically assumed ownership and recorded no fills.
  return {rows:old.map((h:any)=>({...h,position:undefined,legacy:!!h.held})),closed:[]};
}
function commit(value:Book){
  localStorage.setItem(key,JSON.stringify(value));
  window.dispatchEvent(new Event(event));
}
export function useBook(){
  const [data,setData]=useState<Book>({rows:[],closed:[]});
  useEffect(()=>{
    const refresh=()=>setData(book());
    refresh();window.addEventListener(event,refresh);window.addEventListener('storage',refresh);
    return ()=>{window.removeEventListener(event,refresh);window.removeEventListener('storage',refresh)}
  },[]);
  return data;
}
export function identity(s:Strategy){return JSON.stringify([s.instrument,s.timeframe,s.entry_rules,s.exit_rules])}
export function track(w:Watch){
  const data=book();
  if(!w.strategy.instrument||w.strategy.timeframe!=='1d'||!supported(w.strategy))throw Error('Choose a symbol and a supported daily indicator rule.');
  if(data.rows.some(x=>identity(x.strategy)===identity(w.strategy)))throw Error('Already tracked on the dashboard.');
  commit({...data,rows:[w,...data.rows]});
}
export function update(w:Watch,action:'remove'|'review'|'buy'|'sell'|'acknowledge'|'reopen'|'seen',fill?:Fill,day?:number){
  const data=book(),row=data.rows.find(x=>x.id===w.id);
  if(!row||JSON.stringify(row.position)!==JSON.stringify(w.position))throw Error('Position changed. Review it again.');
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
    if(!fill||!Number.isFinite(fill.price)||fill.price<=0||!Number.isSafeInteger(fill.qty)||fill.qty<1||!fill.date||fill.date>barDate(latestBar())||fill.date<'2020-01-06'||[0,6].includes(new Date(fill.date).getUTCDay()))throw Error('Enter a positive fill price, whole shares and a completed demo weekday.');
    if(action==='sell'){
      if(!row.position||fill.qty!==row.position.qty||fill.date<row.position.date)throw Error('Check the sale date and quantity.');
      data.closed.unshift({id:row.id,symbol:row.strategy.instrument,name:row.strategy.name,entry:row.position,exit:fill});
      delete row.position;
    }else{
      if(row.position)throw Error('Already held.');
      row.position=fill;
    }
    delete row.reviewedDay;
    row.legacy=false;
    row.since=barOn(fill.date);
  }
  commit(data);
}
function barOn(date:string){
  let i=latestBar();
  while(i>0&&barDate(i)>date)i--;
  return i;
}
// Sales recorded before ids were stored match only when one strategy fits.
export function saleRow(data:Book,t:Closed){
  const found=data.rows.filter(r=>t.id?r.id===t.id:r.strategy.instrument===t.symbol&&r.strategy.name===t.name);
  return found.length===1?found[0]:undefined;
}
// Only the newest fill of a strategy can be removed, so the history stays consistent.
export function removeFill(target:{id:string}|{sale:number}){
  const data=book(),removedOn=new Date().toISOString();
  let row:Watch|undefined,side:'Buy'|'Sell',fill:Fill;
  if('id' in target){
    row=data.rows.find(r=>r.id===target.id);
    if(!row?.position)throw Error('This purchase is no longer open.');
    side='Buy';fill=row.position;delete row.position;
  }else{
    const trade=data.closed[target.sale];
    row=trade&&saleRow(data,trade);
    if(!row||row.position||data.closed.findIndex(t=>saleRow(data,t)?.id===row!.id)!==target.sale)throw Error('Only the latest entry for a tracked strategy can be removed.');
    side='Sell';fill=trade.exit;row.position=trade.entry;row.since=barOn(trade.entry.date);
    data.closed.splice(target.sale,1);
  }
  delete row.reviewedDay;delete row.acked;
  data.removed=[{...fill,symbol:row.strategy.instrument as string,name:row.strategy.name,side,removedOn},...data.removed??[]];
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
export const fmt=(n?:number)=>n==null?'—':n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
