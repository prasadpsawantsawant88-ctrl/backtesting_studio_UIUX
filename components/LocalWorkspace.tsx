'use client';
import {useEffect,useState,type ReactNode} from 'react';
import {backup,isLocal,openWorkspace,restore,status} from '@/lib/workspace';

export function LocalWorkspace({children}:{children:ReactNode}){
  const [phase,setPhase]=useState('loading');
  const [state,setState]=useState('');
  useEffect(()=>{
    if(!isLocal()){setPhase('preview');return}
    const update=()=>setState(status());
    const warn=(e:BeforeUnloadEvent)=>{if(status()==='Saving…'){e.preventDefault();e.returnValue=true}};
    window.addEventListener('beforeunload',warn);
    window.addEventListener('workspace-status',update);
    openWorkspace().then(()=>setPhase('local')).catch(()=>setPhase('error'));
    return ()=>{window.removeEventListener('workspace-status',update);window.removeEventListener('beforeunload',warn)};
  },[]);
  if(phase==='loading')return <p className="p-6">Opening Backtesting Studio…</p>;
  if(phase==='error')return <p className="p-6" role="alert">Cannot open the local workspace. Check the start.bat window and reload. No records were reset.</p>;
  if(state && state!=='Saving…')return <div className="p-6" role="alert"><p>Changes were not saved. {state}</p>
    <button className="underline p-3" onClick={backup}>Download unsaved copy</button><button className="underline p-3" onClick={()=>location.reload()}>Reload database</button></div>;
  return <>{children}{state && <div role="status" className="fixed bottom-4 right-4 z-50 rounded-lg bg-black text-white px-3 py-2">{state}</div>}</>;
}

export function WorkspaceTools(){
  const [message,setMessage]=useState('');
  if(!isLocal())return null;
  return <section className="grid gap-3">
    <h2 className="text-section font-semibold">Local database</h2>
    <p>SQLite stores your demo portfolio, strategies, watchlist, runs, scans and comparisons on this PC. Backups exclude CSV files, theme and layout preferences.</p>
    <button className="underline text-left" onClick={backup}>Download demo backup</button>
    <label>Restore a backup
      <input className="block max-w-full my-2" type="file" accept=".json" onChange={async e=>{
        const file=e.target.files?.[0];e.target.value='';setMessage('');
        if(file)try{await restore(file)}catch(err){setMessage(err instanceof Error?err.message:'Restore failed.')}
      }}/>
    </label>
    <button className="underline text-left" onClick={()=>restore().catch(e=>setMessage(e.message))}>Undo last restore</button>
    <p role="alert">{message}</p>
  </section>;
}
