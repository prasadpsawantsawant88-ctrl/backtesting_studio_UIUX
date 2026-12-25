// Wording for stored drawdown episodes. Durations are calendar days, as recorded in the result.
export type Episode={start:string;trough:string;recovery:string|null;depth_pct:number;duration_days:number;peak_to_trough_days:number};
export const days=(n:number)=>n+(n===1?' day':' days');
export function summary(episodes:Episode[]){
  if(!episodes.length)return undefined;
  const deepest=episodes.reduce((a,b)=>b.depth_pct<a.depth_pct?b:a);
  const longest=episodes.reduce((a,b)=>b.duration_days>a.duration_days?b:a);
  return {deepest,longest,afterTrough:deepest.recovery?deepest.duration_days-deepest.peak_to_trough_days:null};
}
export function recoveryNote(episodes:Episode[]){
  const s=summary(episodes);
  if(!s)return 'Never below a previous peak';
  return s.deepest.recovery?'Recovered in '+days(s.afterTrough!):'Not recovered · '+days(s.deepest.duration_days)+' below peak';
}
