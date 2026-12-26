export type Freshness={level:'ok'|'incomplete'|'failed'|'stale'|'missing'|'empty';usable:boolean;text:string};
/** Data older than the last close that should exist is never presented as a current signal. */
export function freshness({dataDay,expectedDay,total,evaluated}:{dataDay?:number;expectedDay:number;total:number;evaluated:number}):Freshness{
  if(dataDay==null)return {level:'missing',usable:false,text:'No price data. Signals are not shown.'};
  if(dataDay<expectedDay){
    const n=expectedDay-dataDay;
    return {level:'stale',usable:false,text:'Price data is '+n+(n===1?' session':' sessions')+' behind. Signals are not shown.'};
  }
  if(!total)return {level:'empty',usable:true,text:'Nothing tracked yet'};
  if(!evaluated)return {level:'failed',usable:true,text:'Evaluation failed for all '+total+' tracked'};
  if(evaluated<total)return {level:'incomplete',usable:true,text:'Incomplete: '+evaluated+' of '+total+' evaluated'};
  return {level:'ok',usable:true,text:total===1?'1 tracked strategy evaluated':'All '+total+' tracked strategies evaluated'};
}
