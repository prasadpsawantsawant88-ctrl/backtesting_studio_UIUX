import {useEffect,useState} from 'react';
import {barDate,evaluate,latestBar,supported} from './signals';
import type {Strategy} from './types';

export type Fill={date:string;price:number;qty:number};
export type Watch={id:string;scan?:string;strategy:Strategy;since:number;reviewedDay?:number;legacy?:boolean;position?:Fill;cagr?:number;sharpe?:number;drawdown?:number};
type Closed={symbol:string;name:string;entry:Fill;exit:Fill};
type Book={rows:Watch[];closed:Closed[]};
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
export function update(w:Watch,action:'remove'|'review'|'buy'|'sell'|'acknowledge'|'reopen',fill?:Fill,day?:number){
  const data=book(),row=data.rows.find(x=>x.id===w.id);
  if(!row||JSON.stringify(row.position)!==JSON.stringify(w.position))throw Error('Position changed. Review it again.');
  if(action==='acknowledge'||action==='reopen'){
    if(day!==latestBar())throw Error('A new close is available. Refresh your signals.');
    if(action==='acknowledge')row.reviewedDay=day;
    else delete row.reviewedDay;
  }else if(action==='remove'){
    if(row.position)throw Error('Record a sale before removing this holding.');
    data.rows=data.rows.filter(x=>x.id!==row.id);
  }else if(action==='review')row.legacy=false;
  else{
    if(!fill||!Number.isFinite(fill.price)||fill.price<=0||!Number.isSafeInteger(fill.qty)||fill.qty<1||!fill.date||fill.date>barDate(latestBar())||fill.date<'2020-01-06'||[0,6].includes(new Date(fill.date).getUTCDay()))throw Error('Enter a positive fill price, whole shares and a completed demo weekday.');
    if(action==='sell'){
      if(!row.position||fill.qty!==row.position.qty||fill.date<row.position.date)throw Error('Check the sale date and quantity.');
      data.closed.unshift({symbol:row.strategy.instrument,name:row.strategy.name,entry:row.position,exit:fill});
      delete row.position;
    }else{
      if(row.position)throw Error('Already held.');
      row.position=fill;
    }
    delete row.reviewedDay;
    row.legacy=false;
    row.since=latestBar();
    while(row.since>0&&barDate(row.since)>fill.date)row.since--;
  }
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
  return {series,now,exit,state};
}
export const fmt=(n?:number)=>n==null?'—':n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
