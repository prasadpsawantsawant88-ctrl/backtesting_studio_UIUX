let cache:Promise<Record<string,string>>|undefined;
/** Company names by symbol, from the bundled preview list. */
export function companyNames(){
  return cache??=fetch('/studio.json').then(r=>r.json()).then(s=>Object.fromEntries(
    [...(s.assets??[]),...(s.top?.companies??[])].map((c:any)=>[c.symbol,c.name]))).catch(()=>{cache=undefined;return {}});
}
