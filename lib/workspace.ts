type Values = Record<string,string>;
const headers = {'X-Studio':'local','Content-Type':'application/json'};
const format = 'backtesting-studio/demo/1';
export const isLocal = () => typeof window !== 'undefined' && location.origin === 'http://127.0.0.1:8432';
let values: Values = {}, version = '', pending: Values = {}, busy = false, failure = '';
let loading: Promise<void> | undefined;
const notify = () => window.dispatchEvent(new Event('workspace-status'));
export const status = () => failure || (busy ? 'Saving…' : '');

async function send(changes:Values, replace=false) {
  const response = await fetch('/local-data',{method:'PUT',headers,body:JSON.stringify({version,values:changes,replace})});
  if(response.status===409) throw Error('Another window saved changes. Reload and repeat your last edit.');
  if(!response.ok) throw Error('SQLite could not save this data. Check the file and the local server.');
  version=(await response.json()).version;
}
export function openWorkspace() {
  return loading ??= (async()=>{
    const r=await fetch('/local-data',{headers,cache:'no-store'});
    if(!r.ok) throw Error('Unable to open your local database.');
    const snap=await r.json();
    if(snap.format!==format) throw Error('Unknown database format.');
    values=snap.values;version=snap.version;
    if(!Object.keys(values).length) {
      const older:Values={};
      for(const key of ['preview.portfolio.v2','preview.tracked.v1','preview.watch','preview.strategies','preview.runs','preview.batches','preview.universes','preview.comparisons','library.favourites.v1']){
        const raw=localStorage.getItem(key);
        if(raw!==null) older[key]=raw;
      }
      if(Object.keys(older).length && confirm('Copy existing preview records from this browser to SQLite? They will remain demo records. Cancel to start a separate workspace.')){
        await send(older);values=older;
      }
    }
  })();
}
async function flush(){
  busy=true;notify();
  try {
    while(Object.keys(pending).length){
      const batch=pending;pending={};
      await send(batch);
    }
  } catch(e){failure=e instanceof Error?e.message:'Save failed.'}
  finally{busy=false;notify()}
}
export const workspace={
  getItem(key:string){return isLocal()?values[key]??null:localStorage.getItem(key)},
  setItem(key:string,value:string){
    if(!isLocal())return localStorage.setItem(key,value);
    if(failure)throw Error(failure);
    if(values[key]===value)return;
    values[key]=value;pending[key]=value;
    if(!busy){busy=true;queueMicrotask(flush)}
  }
};
export function backup(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({format,values})],{type:'application/json'}));
  a.download='studio-demo-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
export async function restore(file?:File){
  const data=file ? JSON.parse(await file.text()) : await fetch('/local-data/previous',{headers,cache:'no-store'}).then(r=>r.json());
  if(!data)throw Error('No prior restore to undo.');

  if(data.format!==format||!data.values||!Object.keys(data.values).length)throw Error('Choose a Studio demo backup.');
  if(status())throw Error('Wait for saving to finish.');
  if(!confirm(file?'Replace the current demo workspace with this backup? A recovery copy will remain in SQLite.':'Return to the workspace from before your last restore? This also replaces edits since then.'))return;
  busy=true;notify();
  try{await send(data.values,true);location.reload()}
  catch(e){busy=false;notify();throw e}
}
