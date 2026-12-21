type Rule = Record<string, any>;
const comparisons:Record<string,string> = {
  gt:'is above', lt:'is below', ge:'is at or above', le:'is at or below',
  gte:'is at or above', lte:'is at or below', eq:'equals',
  crosses_above:'crosses above', crosses_below:'crosses below'
};

function operand(x:Rule) {
  if (!x?.ind) return String(x?.value ?? '…');
  const params = Object.entries(x.params ?? {});
  const name = x.ind.replaceAll('_',' ').toUpperCase();
  if (!params.length) return name;
  if (params.length===1 && params[0][0]==='period') return name+' '+params[0][1];
  return name+' ('+params.map(([key,v])=>key+' '+v).join(', ')+')';
}

export function describe(c:Rule):string {
  if (c.conditions) {
    const parts=c.conditions.map((child:Rule)=>child.conditions?'('+describe(child)+')':describe(child));
    if (!parts.length) return 'No conditions';
    if (c.logic==='NOT') return 'None of the following apply — '+parts.join(' or ');
    return parts.join(c.logic==='OR'?' or ':' and ');
  }
  const op=c.operator, left=operand(c.left), right=operand(c.right);
  if (op.endsWith('_for')) return left+(op==='rising_for'?' rises':' falls')+' for '+right+' consecutive bars';
  if (op.startsWith('pct_')) {
    const r=c.reference;
    const target=r?.type==='entry_price'?'entry price':r?.type==='bars_ago'?r.bars+' bars ago':
      r?.period?'the previous '+r.period+' bars’ '+(r.type==='rolling_high'?'high':'low'):'…';
    return left+' changes by '+(op==='pct_change_gte'?'at least ':'at most ')+right+'% relative to '+target;
  }
  return left+' '+(comparisons[op]??op)+' '+right;
}

export function ruleErrors(group:Rule,key:string) {
  const errors:string[]=[];
  let i=0;
  function visit(g:Rule) {
    for (const c of g.conditions) {
      if(c.conditions){
        if(!c.conditions.length) errors.push(key.replaceAll('_',' ')+ ' has an empty group. Fill or remove it.');
        visit(c);
        continue;
      }
      i++;
      const fail=(message:string)=>errors.push(key+' condition #'+i+': '+message);
      for(const x of [c.left,c.right]){
        if(!x?.ind && !Number.isFinite(x?.value)) fail('Enter a number or choose an indicator.');
        for(const [name,v] of Object.entries(x?.params??{})){
          if(!Number.isFinite(v)||(['period','slow','fast','signal'].includes(name)&&(!Number.isInteger(v)||Number(v)<1)))
            fail('Check the '+name+' parameter. Periods must be positive whole numbers.');
        }
      }
      if(c.operator.endsWith('_for')&&(!Number.isInteger(c.right.value)||c.right.value<1||c.right.value>250))fail('Use 1 to 250 consecutive bars.');
      if(c.operator.startsWith('pct_')){
        const r=c.reference;
        const n=r?.type==='bars_ago'?r.bars:r?.period;
        if(r?.type!=='entry_price'&&(!Number.isInteger(n)||n<1))fail('Choose a reference and a positive whole number of bars.');
      }
    }
  }
  visit(group);
  return errors;
}

export function starter(kind:string){
  const ind=(period:number)=>({ind:kind==='rsi'?'rsi':kind==='ema'?'ema':'sma',params:{period}});
  const left=ind(kind==='rsi'?14:kind==='reverse'?50:20);
  const rule=(entry:boolean)=>({logic:entry?'AND':'OR',conditions:[{
    left, operator:kind==='rsi'?(entry?'lt':'gt'):(entry?'crosses_above':'crosses_below'),
    right:kind==='rsi'?{value:entry?30:70}:ind(kind==='reverse'?20:50)
  }]});
  return {entry_rules:rule(true),exit_rules:rule(false),preset:null};
}
