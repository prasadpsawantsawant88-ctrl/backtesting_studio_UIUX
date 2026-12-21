import type {Asset, DataCfg, Strategy} from './types';
export interface Draft {
  step:number; multi:boolean; picked:string[];
  strategy:Strategy; data:DataCfg; asset:Asset|null; evaluation:{mode:string};
  pending?:string;
}
const latest='bs.activeDraft';
const key=(id:string)=>'bs.setup.'+id;
export function readDraft(id?:string):Draft|null {
  try {
    const d=JSON.parse(sessionStorage.getItem(key(id||sessionStorage.getItem(latest)||''))||'null');
    return d?.strategy?.entry_rules && d.data && d.evaluation && Array.isArray(d.picked) ? d : null;
  } catch {return null}
}
export function activeDraft(){return sessionStorage.getItem(latest)}
export function writeDraft(id:string,draft:Draft){
  sessionStorage.setItem(key(id),JSON.stringify(draft));
  if(draft.strategy.instrument||draft.multi||draft.step>0)sessionStorage.setItem(latest,id);
}
export function completeDraft(id:string,path:string){
  sessionStorage.setItem(key(id),JSON.stringify({completed:path}));
  if(activeDraft()===id)sessionStorage.removeItem(latest);
}
export function completedPath(id:string){
  try {
    const path=JSON.parse(sessionStorage.getItem(key(id))||'null')?.completed;
    return /^\/(results|batch)\/\?id=[\w-]+$/.test(path)?path:null;
  }catch{return null}
}
