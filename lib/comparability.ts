// Plain reasons why compared rows may not be like for like. Reads stored fields only.
export type Row={id:string;window:string;instrument?:string;start?:string;end?:string;starting_capital?:number;commission_rate?:number;slippage_rate?:number;n_trades?:number};
export const SMALL_SAMPLE=5;
const kinds:Record<string,string>={full:'exploratory',training:'training',validation:'validation',test:'final test'};
const unique=(values:string[])=>Array.from(new Set(values));
export function differences(rows:Row[],name:(id:string)=>string){
  const out:{title:string;detail:string}[]=[];
  // A missing value is reported as not recorded and never treated as matching.
  const check=(title:string,value:(r:Row)=>string|undefined)=>{
    const values=unique(rows.map(r=>value(r)??'not recorded'));
    if(values.length>1)out.push({title,detail:values.join(' · ')});
  };
  check('Companies differ',r=>r.instrument);
  check('Periods differ',r=>r.start&&r.end?r.start.slice(0,10)+' to '+r.end.slice(0,10):undefined);
  check('Test stages are mixed',r=>kinds[r.window]??r.window);
  check('Starting capital differs',r=>r.starting_capital==null?undefined:'₹'+r.starting_capital.toLocaleString('en-IN'));
  const pct=(n?:number)=>n==null?'not recorded':+(n*100).toFixed(3)+'%';
  check('Charges differ',r=>r.commission_rate==null&&r.slippage_rate==null?undefined:'commission '+pct(r.commission_rate)+', slippage '+pct(r.slippage_rate)+' per side');
  const small=rows.filter(r=>r.n_trades!=null&&r.n_trades<SMALL_SAMPLE);
  if(small.length)out.push({title:'Fewer than '+SMALL_SAMPLE+' trades',detail:small.map(r=>name(r.id)+' ('+(kinds[r.window]??r.window)+'): '+r.n_trades).join(' · ')});
  return out;
}
// Numbers runs that share a strategy name and company, oldest first.
export function runNames(list:{id:string;name:string;instrument:string;created_at:string}[]){
  const groups:Record<string,typeof list>={};
  for(const l of list)(groups[l.name+' on '+l.instrument]??=[]).push(l);
  return Object.fromEntries(Object.entries(groups).flatMap(([label,runs])=>
    [...runs].sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)).map((r,i)=>[r.id,runs.length>1?label+' · run '+(i+1):label])));
}
