// Synthetic weekday bars only. The preview never reads a live quote.
import type {Strategy} from './types';
const epoch=Date.UTC(2020,0,6);
const ms=86400000;
export function barDate(i:number){
  return new Date(epoch+(Math.floor(i/5)*7+i%5)*ms).toISOString().slice(0,10);
}
export function latestBar(){
  const days=Math.floor((Date.now()+19800000-16*3600000-epoch)/ms);
  return Math.floor(days/7)*5+Math.min(4,days%7);
}
/** Last bar on or before a date. */
export function barOn(date:string,latest=latestBar()){
  let i=latest;
  while(i>0&&barDate(i)>date)i--;
  return i;
}
export function reverseSma(base:Strategy){
  const s=structuredClone(base);
  s.name='SMA 50 over 20';s.preset='reverse_sma';
  s.description='Enter when SMA 50 crosses above SMA 20. Exit on the opposite cross.';
  for(const g of [s.entry_rules,s.exit_rules]){
    const c=g.conditions[0];[c.left,c.right]=[c.right,c.left];
  }
  return s;
}
type Node=Record<string,any>;
const words:Record<string,string>={crosses_above:'crosses above',crosses_below:'crosses below',gt:'>',lt:'<',gte:'≥',lte:'≤'};
function label(n:Node):string{
  if(Number.isFinite(n.value))return String(n.value);
  const p=n.params||{};
  if(['sma','ema','rsi'].includes(n.ind)&&Number.isInteger(p.period)&&p.period>0&&p.period<=200)return n.ind.toUpperCase()+' '+p.period;
  if(['macd_line','macd_signal'].includes(n.ind)&&[p.fast,p.slow,p.signal??9].every(v=>Number.isInteger(v)&&v>0&&v<=200))
    return 'MACD '+(n.ind==='macd_line'?'line ':'signal ')+p.fast+'/'+p.slow+(n.ind==='macd_signal'?'/'+(p.signal??9):'');
  throw Error('Unsupported indicator');
}
/** Why the rules cannot be evaluated, in plain words, or null when they can. */
export function problem(s:Strategy):string|null{
  if(!s||typeof s!=='object')return 'The saved strategy is missing.';
  if(s.mode!=='long_only')return 'Only long-only strategies can be evaluated here.';
  if(Object.values(s.risk||{}).some(Boolean))return 'It uses stops or other risk limits, which daily tracking does not evaluate.';
  for(const [side,g] of [['Entry',s.entry_rules],['Exit',s.exit_rules]] as const){
    if(!g||!Array.isArray(g.conditions)||!g.conditions.length)return side+' rules are missing.';
    if(!['AND','OR'].includes(g.logic))return side+' rules use an unsupported way of combining conditions.';
    for(const c of g.conditions as Node[]){
      if(!c||!Object.hasOwn(words,c.operator))return side+' rule uses the unsupported comparison “'+String(c?.operator)+'”.';
      for(const n of [c.left,c.right]){
        try{label(n)}catch{
          return n?.ind?side+' rule uses “'+String(n.ind)+'”, which is unsupported or has a missing or invalid setting.':side+' rule has a missing or invalid value.';
        }
      }
    }
  }
  return null;
}
export function supported(s:Strategy){return problem(s)===null}
/** The saved rules in words, so reports and cards quote the same definition. */
export function ruleText(s:Strategy){
  if(!supported(s))return null;
  const side=(g:any)=>g.conditions.map((c:Node)=>[label(c.left),words[c.operator],label(c.right)].join(' ')).join(' '+g.logic+' ');
  return {entry:side(s.entry_rules),exit:side(s.exit_rules)};
}
/** Demo closes depend only on the symbol and the day, so a holding can be valued even if its rules cannot run. */
export function demoCloses(symbol:string,start:number,to:number){
  const seed=[...symbol].reduce((v,c)=>(v*31+c.charCodeAt(0))>>>0,1);
  return Array.from({length:to-start+1},(_,i)=>{
    const t=start+i+seed%5000;
    return (120+seed%2100)*(1+.085*Math.sin(t*2*Math.PI/(55+seed%29))+.025*Math.cos(t*.41)+.006*Math.sin(t*1.2));
  });
}
function ema(y:number[],n:number){
  const k=2/(n+1);let last=y[0];
  return y.map(v=>last+=k*(v-last));
}
export function evaluate(s:Strategy,from:number,to:number){
  if(!supported(s))throw Error('Unsupported rule');
  const start=from-600;
  const close=demoCloses(s.instrument as string,start,to);
  const lines=new Map<string,number[]>();
  function compile(n:Node){
    const name=label(n);
    if(Number.isFinite(n.value))return (i:number)=>Number(n.value);
    if(!lines.has(name)){
      const p=n.params,k=p.period;
      let values:number[];
      if(n.ind==='sma'){
        let sum=0;values=close.map((v,i)=>{sum+=v-(close[i-k]||0);return sum/k});
      }else if(n.ind==='ema')values=ema(close,k);
      else if(n.ind==='rsi'){
        const changes=close.map((v,i)=>i?v-close[i-1]:0);
        const up=ema(changes.map(x=>Math.max(0,x)),2*k-1),down=ema(changes.map(x=>Math.max(0,-x)),2*k-1);
        values=up.map((u,i)=>u+down[i]?100*u/(u+down[i]):50);
      }else{
        const slow=ema(close,p.slow);
        const line=ema(close,p.fast).map((v,i)=>v-slow[i]);
        values=n.ind==='macd_line'?line:ema(line,p.signal??9);
      }
      lines.set(name,values);
    }
    return (i:number)=>lines.get(name)![i];
  }
  function group(g:Node){
    const checks=g.conditions.map((c:Node)=>{
      const a=compile(c.left),b=compile(c.right);
      const test=(i:number)=>{
        const x=a(i),y=b(i);
        switch(c.operator){
          case 'crosses_above':return a(i-1)<=b(i-1)&&x>y;
          case 'crosses_below':return a(i-1)>=b(i-1)&&x<y;
          case 'gt':return x>y;
          case 'lt':return x<y;
          case 'gte':return x>=y;
          case 'lte':return x<=y;
          default:return false;
        }
      };
      const side=(n:Node,v:(i:number)=>number,i:number):Operand=>({name:label(n),fixed:Number.isFinite(n.value),previous:v(i-1),current:v(i)});
      return {test,detail:(i:number)=>({operator:c.operator as string,met:test(i),left:side(c.left,a,i),right:side(c.right,b,i)})};
    });
    const test=(i:number)=>g.logic==='AND'?checks.every((c:any)=>c.test(i)):checks.some((c:any)=>c.test(i));
    return {text:g.conditions.map((c:Node)=>[label(c.left),words[c.operator],label(c.right)].join(' ')).join(' '+g.logic+' '),test,checks,logic:g.logic as 'AND'|'OR'};
  }
  const entry=group(s.entry_rules),exit=group(s.exit_rules);
  const bar=(day:number)=>{
    const i=day-start;
    return {day,close:close[i],buy:entry.test(i),sell:exit.test(i),values:Array.from(lines,([name,v])=>({name,previous:v[i-1],current:v[i]}))};
  };
  /** Each condition of one rule at a close, with the last close it was true (the crossover date for crosses). */
  const explain=(side:'entry'|'exit',day:number):Explanation=>{
    const g=side==='entry'?entry:exit,i=day-start;
    return {side,day,logic:g.logic,met:g.test(i),conditions:g.checks.map((c:any)=>{
      let last:number|undefined;
      for(let k=i;k>Math.max(1,i-LAST_TRUE_LOOKBACK);k--)if(c.test(k)){last=k+start;break}
      return {...c.detail(i),last};
    })};
  };
  return {entry:entry.text,exit:exit.text,bar,explain};
}
export const LAST_TRUE_LOOKBACK=250;
export type Operand={name:string;fixed:boolean;previous:number;current:number};
export type Condition={operator:string;met:boolean;left:Operand;right:Operand;last?:number};
export type Explanation={side:'entry'|'exit';day:number;logic:'AND'|'OR';met:boolean;conditions:Condition[]};
const relation:Record<string,string>={gt:'above',lt:'below',gte:'at or above',lte:'at or below'};
const figure=(n:number)=>n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const longDate=(day:number)=>new Date(barDate(day)).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export function conditionName(c:Condition){return c.left.name+' '+words[c.operator]+' '+c.right.name}
/** One plain sentence about a condition at its evaluation date. */
export function sentence(c:Condition,day:number){
  const {left:l,right:r}=c;
  if(c.operator.startsWith('crosses')){
    const way=c.operator==='crosses_above'?'above':'below';
    if(c.met)return l.name+' crossed '+way+' '+r.name+' on '+longDate(day)+'.';
    const now=l.current>r.current?'above':l.current<r.current?'below':'level with';
    return l.name+' did not cross '+way+' '+r.name+' on '+longDate(day)+'. It is '+now+' '+r.name+'; '+
      (c.last!=null?'it last crossed '+way+' on '+longDate(c.last)+'.':'no such cross in the previous '+LAST_TRUE_LOOKBACK+' sessions.');
  }
  return l.name+' was '+figure(l.current)+' on '+longDate(day)+', which is '+(c.met?'':'not ')+relation[c.operator]+' '+(r.fixed?String(r.current):r.name+' ('+figure(r.current)+')')+'.';
}
export function outcome(e:Explanation){
  const rule=e.side==='entry'?'Entry':'Exit',n=e.conditions.length,m=e.conditions.filter(c=>c.met).length;
  const verdict=rule+' rule '+(e.met?'met':'not met');
  return n===1?verdict+'.':verdict+': '+m+' of '+n+' conditions true, '+(e.logic==='AND'?'all are needed.':'any one is enough.');
}

type Series=ReturnType<typeof evaluate>;
const entryOn=(s:Series,i:number)=>{const b=s.bar(i);return b.buy&&!b.sell};
// Closes after `after` and before `day` where a rule turned from false to true.
export function missedEvents(series:Series,after:number,day:number,skip:number[]=[]){
  const events:{day:number;kind:'entry'|'exit'}[]=[];
  for(let i=after+1;i<day;i++){
    if(skip.includes(i))continue;
    if(entryOn(series,i)&&!entryOn(series,i-1))events.push({day:i,kind:'entry'});
    else if(series.bar(i).sell&&!series.bar(i-1).sell)events.push({day:i,kind:'exit'});
  }
  return events;
}
// First close of the unbroken run of entry matches ending on `day`.
export function entrySince(series:Series,day:number){
  let i=day;
  while(i>day-250&&entryOn(series,i-1))i--;
  return i;
}
export type SignalEvent={day:number;kind:'entry'|'exit';status:'current'|'reversed'|'past';reversed?:number};
/** Every close from `from` to `day` where a rule turned true, newest first. */
export function history(series:Pick<Series,'bar'>,from:number,day:number,holding?:{exit?:number}):SignalEvent[]{
  const s=series as Series,out:SignalEvent[]=[];
  const running=entryOn(s,day)?entrySince(s,day):undefined;
  for(let i=from;i<=day;i++){
    const kind=entryOn(s,i)&&!entryOn(s,i-1)?'entry':s.bar(i).sell&&!s.bar(i-1).sell?'exit':undefined;
    if(!kind)continue;
    let reversed:number|undefined;
    if(kind==='entry')for(let k=i+1;k<=day;k++)if(s.bar(k).sell){reversed=k;break}
    const current=kind==='entry'?!holding&&running===i:holding?holding.exit===i:i===day;
    out.push({day:i,kind,status:current?'current':reversed!=null?'reversed':'past',reversed});
  }
  return out.reverse();
}
