// Portfolio records: reading storage safely, validating fills and applying corrections. No React, no browser APIs.
import {barDate,barOn} from './signals.ts';
import type {Strategy} from './types';

/** `before` is the watch state a purchase replaced, so removing that purchase can restore it. */
export type Before={since:number;seenDay?:number;acked?:number[];reviewedDay?:number};
export type Fill={date:string;price:number;qty:number;before?:Before};
export type Watch={id:string;scan?:string;strategy:Strategy;since:number;trackedSince?:number;reviewedDay?:number;acked?:number[];seenDay?:number;legacy?:boolean;position?:Fill;cagr?:number;sharpe?:number;drawdown?:number};
export type Closed={id?:string;key?:string;symbol:string;name:string;entry:Fill;exit:Fill};
export type Removed={date:string;price:number;qty:number;symbol:string;name:string;side:'Buy'|'Sell';removedOn:string};
export type Book={rows:Watch[];closed:Closed[];removed?:Removed[];unread?:{rows:unknown[];closed:unknown[]}};

export const FIRST_DATE='2020-01-06';
export function identity(s:Strategy){return JSON.stringify([s?.instrument,s?.timeframe,s?.entry_rules,s?.exit_rules])}

const isObject=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isDate=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function validFill(f:unknown):f is Fill{
  return isObject(f)&&isDate(f.date)&&Number.isFinite(f.price)&&f.price>0&&Number.isSafeInteger(f.qty)&&f.qty>0;
}

/** Records that cannot be understood are set aside, never dropped: `serialise` writes them back. */
export function parseBook(raw:string,latest:number):Book{
  const data=JSON.parse(raw);
  if(!isObject(data)||!Array.isArray(data.rows))throw Error('Unrecognised portfolio data');
  const unread={rows:[] as unknown[],closed:[] as unknown[]},ids=new Set<string>();
  const rows:Watch[]=[],closed:Closed[]=[];
  for(const r of data.rows){
    if(!isObject(r)||typeof r.id!=='string'||!isObject(r.strategy)||ids.has(r.id)){unread.rows.push(r);continue}
    ids.add(r.id);
    // A missing or impossible start date means "from today", which cannot invent past signals.
    const since=Number.isInteger(r.since)&&r.since>=0&&r.since<=latest?r.since:latest;
    const row={...r,since} as Watch;
    if(row.acked&&!Array.isArray(row.acked))delete row.acked;
    if(row.seenDay!=null&&!Number.isInteger(row.seenDay))delete row.seenDay;
    if(!row.position)delete row.position;
    rows.push(row);
  }
  for(const t of Array.isArray(data.closed)?data.closed:[]){
    if(isObject(t)&&typeof t.symbol==='string'&&typeof t.name==='string'&&validFill(t.entry)&&validFill(t.exit))closed.push(t as Closed);
    else unread.closed.push(t);
  }
  const removed=Array.isArray(data.removed)?data.removed.filter(isObject) as Removed[]:undefined;
  return {rows,closed,...(removed?{removed}:{}),...(unread.rows.length||unread.closed.length?{unread}:{})};
}
export function serialise({unread,...data}:Book){
  return JSON.stringify(unread?{...data,rows:[...data.rows,...unread.rows],closed:[...data.closed,...unread.closed]}:data);
}

/** Sales of the same strategy, newest record first. Older records have no rule key, so they match by id or name. */
export function salesOf(data:Book,row:Watch){
  const key=identity(row.strategy);
  return data.closed.filter(t=>t.key?t.key===key:t.id?t.id===row.id:t.symbol===row.strategy.instrument&&t.name===row.strategy.name);
}
const last=(dates:string[])=>dates.reduce((a,b)=>b>a?b:a,'');
const say=(date:string)=>new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

export function fillError(data:Book,row:Watch,side:'buy'|'sell',fill:Fill,latest:number):string|null{
  if(!isDate(fill.date))return 'Enter the fill date.';
  if(!Number.isFinite(fill.price)||fill.price<=0||fill.price>10000000)return 'Enter a fill price above zero and no more than ₹1,00,00,000.';
  if(!Number.isSafeInteger(fill.qty)||fill.qty<1||fill.qty>100000000)return 'Enter a whole number of shares, at least 1.';
  if(fill.date>barDate(latest))return 'That date is after the latest close ('+say(barDate(latest))+'). Record a fill once its day has closed.';
  if(fill.date<FIRST_DATE)return 'Demo prices start on '+say(FIRST_DATE)+'.';
  if([0,6].includes(new Date(fill.date).getUTCDay()))return 'The market is closed on weekends. Choose a weekday.';
  if(side==='sell'){
    if(!row.position)return 'There is no open holding to sell.';
    if(!validFill(row.position))return 'The recorded purchase cannot be read. Remove that record, then enter it again.';
    if(fill.date<row.position.date)return 'The sale cannot be dated before the purchase on '+say(row.position.date)+'. If the purchase date is wrong, remove that purchase and record it again.';
    if(fill.qty!==row.position.qty)return 'Partial sales are not supported yet. Sell all '+row.position.qty+' shares.';
    return null;
  }
  if(row.position)return 'This strategy already has an open holding. Record its sale first.';
  const exit=last(salesOf(data,row).map(t=>t.exit.date));
  if(fill.date<exit)return 'This strategy was held until '+say(exit)+', so a new purchase must be dated '+say(exit)+' or later. If that sale is wrong, remove it in Portfolio, under Transaction history.';
  return null;
}
export function applyFill(data:Book,row:Watch,side:'buy'|'sell',{date,price,qty}:Fill,latest:number){
  const error=fillError(data,row,side,{date,price,qty},latest);
  if(error)throw Error(error);
  if(side==='sell'){
    data.closed.unshift({id:row.id,key:identity(row.strategy),symbol:row.strategy.instrument as string,name:row.strategy.name,entry:row.position!,exit:{date,price,qty}});
    delete row.position;
  }else{
    const {since,seenDay,acked,reviewedDay}=row;
    row.position={date,price,qty,before:{since,seenDay,acked:acked?[...acked]:undefined,reviewedDay}};
  }
  delete row.reviewedDay;
  row.legacy=false;
  row.since=barOn(date,latest);
}

// Sales recorded before ids were stored match only when one strategy fits.
export function saleRow(data:Book,t:Closed){
  const found=data.rows.filter(r=>t.id?r.id===t.id:r.strategy.instrument===t.symbol&&r.strategy.name===t.name);
  return found.length===1?found[0]:undefined;
}
/** Removes only the newest fill of a strategy, so the remaining history stays possible. */
export function applyRemoveFill(data:Book,target:{id:string}|{sale:number},latest:number,removedOn:string){
  let row:Watch|undefined,side:'Buy'|'Sell',fill:Fill;
  if('id' in target){
    row=data.rows.find(r=>r.id===target.id);
    if(!row?.position)throw Error('This purchase is no longer open.');
    side='Buy';fill=row.position;delete row.position;
    const sold=last(salesOf(data,row).map(t=>t.exit.date));
    // Older purchases did not keep the earlier state: restart from the last sale, or today, so no past signal is invented.
    const before=fill.before??{since:sold?barOn(sold,latest):latest};
    delete row.reviewedDay;delete row.acked;delete row.seenDay;
    Object.assign(row,JSON.parse(JSON.stringify(before)));
  }else{
    const trade=data.closed[target.sale];
    row=trade&&saleRow(data,trade);
    if(!row||row.position||data.closed.findIndex(t=>saleRow(data,t)?.id===row!.id)!==target.sale)throw Error('Only the latest entry for a tracked strategy can be removed.');
    side='Sell';fill=trade.exit;row.position=trade.entry;row.since=barOn(trade.entry.date,latest);
    delete row.reviewedDay;delete row.acked;
    data.closed.splice(target.sale,1);
  }
  const {date,price,qty}=fill;
  data.removed=[{date,price,qty,symbol:row.strategy.instrument as string,name:row.strategy.name,side,removedOn},...data.removed??[]];
}

/** Holdings recorded before these rules may overlap an earlier sale. Report them; change nothing. */
export function overlaps(data:Book){
  const found:string[]=[];
  const spans=new Map<string,{from:string;to:string;label:string}[]>();
  const add=(key:string,from:string,to:string,label:string)=>spans.set(key,[...spans.get(key)??[],{from,to,label}]);
  for(const t of data.closed){
    const label=t.symbol+' · '+t.name;
    if(t.exit.date<t.entry.date)found.push(label+': sold on '+say(t.exit.date)+', before the purchase on '+say(t.entry.date)+'.');
    add(t.symbol+'|'+t.name,t.entry.date,t.exit.date,label);
  }
  for(const r of data.rows)if(validFill(r.position))add(r.strategy.instrument+'|'+r.strategy.name,r.position.date,'9999-12-31',r.strategy.instrument+' · '+r.strategy.name);
  for(const list of spans.values()){
    list.sort((a,b)=>a.from.localeCompare(b.from)||a.to.localeCompare(b.to));
    for(let i=1;i<list.length;i++)if(list[i].from<list[i-1].to){found.push(list[i].label+': the purchase on '+say(list[i].from)+' falls inside an earlier holding period.');break}
  }
  return found;
}

export type Holding={qty:number;price:number;close?:number};
/** Before fees. A holding without a price is left out of value and profit, and counted in `unpriced`. */
export function totals(holdings:Holding[],closed:Closed[]){
  const priced=holdings.filter(h=>Number.isFinite(h.close));
  const invested=holdings.reduce((v,h)=>v+h.qty*h.price,0);
  const pricedCost=priced.reduce((v,h)=>v+h.qty*h.price,0);
  const value=priced.reduce((v,h)=>v+h.qty*h.close!,0);
  const open=value-pricedCost;
  const realised=closed.reduce((v,t)=>v+(t.exit.price-t.entry.price)*t.entry.qty,0);
  return {invested,value,open,openPct:pricedCost?open/pricedCost*100:null,realised,total:open+realised,unpriced:holdings.length-priced.length};
}
