// Totals recorded fills by strategy name or by instrument. Profit comes from each
// recorded purchase and its own sale, so nothing is re-matched across strategies.
export type Position={id:string;symbol:string;name:string;qty:number;cost:number;price:number};
export type Trade={id?:string;symbol:string;name:string;qty:number;cost:number;price:number};
export type Line={label:string;id?:string;open:boolean;closed:number};
export type Group={key:string;invested:number;value:number;openPnl:number;realised:number;closed:number;share:number;lines:Line[]};
export function exposure(open:Position[],trades:Trade[],tracked:{id:string;symbol:string;name:string}[],by:'name'|'symbol'):Group[]{
  const groups=new Map<string,Group>();
  const group=(key:string)=>{
    let g=groups.get(key);
    if(!g){g={key,invested:0,value:0,openPnl:0,realised:0,closed:0,share:0,lines:[]};groups.set(key,g)}
    return g;
  };
  const line=(g:Group,t:{id?:string;symbol:string;name:string})=>{
    // Sales recorded before ids were stored match only when one tracked strategy fits.
    const found=tracked.filter(r=>t.id?r.id===t.id:r.symbol===t.symbol&&r.name===t.name);
    const id=found.length===1?found[0].id:undefined,label=by==='name'?t.symbol:t.name;
    let l=g.lines.find(x=>x.id===id&&x.label===label);
    if(!l){l={label,id,open:false,closed:0};g.lines.push(l)}
    return l;
  };
  for(const p of open){
    const g=group(p[by]);
    g.invested+=p.qty*p.cost;g.value+=p.qty*p.price;g.openPnl+=p.qty*(p.price-p.cost);
    line(g,p).open=true;
  }
  for(const t of trades){
    const g=group(t[by]);
    g.realised+=t.qty*(t.price-t.cost);g.closed++;
    line(g,t).closed++;
  }
  const total=[...groups.values()].reduce((v,g)=>v+g.value,0);
  return [...groups.values()].map(g=>({...g,share:total?g.value/total*100:0})).sort((a,b)=>b.value-a.value||a.key.localeCompare(b.key));
}
