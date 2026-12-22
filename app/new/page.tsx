'use client';
import {Modes} from '@/components/Modes';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banner, Button, Card, Chip, Field, Input, ProgressBar, Section, Select, Skeleton } from '@/components/ui';
import { DataQualityPanel } from '@/components/DataQuality';
import { api } from '@/lib/api';
import { activeDraft,readDraft,writeDraft,completeDraft,completedPath } from '@/lib/draft';
import { useApp, DEFAULT_DATA } from '@/lib/state';
import { inr } from '@/lib/format';
import type { Asset } from '@/lib/types';

// Retain legacy draft indices. All old setup steps open the unified editor.
const STEPS = [['asset'], ['configure'], ['capital'], ['period'], ['review']];

const SECTIONS = ['Indicator strategies', 'Candlestick strategies', 'Rule templates'];

function MultiPicker({ presets, saved, picked, setPicked, pq, setPq, psec, setPsec }: any) {
  const sectionOf = (p: any) => p.section ?? 'Indicator strategies';
  const shown = presets.filter((p: any) => (psec === 'All' || sectionOf(p) === psec) && (!pq || `${p.name} ${p.family} ${p.desc}`.toLowerCase().includes(pq.toLowerCase())));
  const toggle = (k: string) => setPicked((x: string[]) => (x.includes(k) ? x.filter(y => y !== k) : [...x, k]));
  const addAll = (keys: string[]) => setPicked((x: string[]) => [...x, ...keys.filter(k => !x.includes(k))]);
  const allKeys = [...presets.map((p: any) => 'p:' + p.id), ...saved.map((v: any) => 's:' + v.id)];
  const shownKeys = [...shown.map((p:any)=>'p:'+p.id),...(psec==='All'?saved.filter((v:any)=>v.name.toLowerCase().includes(pq.toLowerCase())).map((v:any)=>'s:'+v.id):[])];
  const allShownPicked = shownKeys.length > 0 && shownKeys.every((k: string) => picked.includes(k));
  return (
    <div className="grid gap-3">
      <div className="flex gap-2 flex-wrap items-end">
        <label className="text-chip text-muted">Search<Input value={pq} placeholder="e.g. hammer, RSI, breakout" onChange={e => setPq(e.target.value)} /></label>
        <Button variant="primary" onClick={() => addAll(allKeys)}>Select all ({allKeys.length})</Button>
        <Button onClick={() => (allShownPicked ? setPicked((x: string[]) => x.filter(k => !shownKeys.includes(k))) : addAll(shownKeys))} disabled={shownKeys.length === 0}>{allShownPicked ? 'Unselect' : 'Select'} the {shownKeys.length} shown</Button>
        <Button onClick={() => setPicked([])} disabled={picked.length === 0}>Clear selection</Button>
        <span className="text-base13 text-body" role="status">{picked.length} selected</span>
      </div>
      <div className="flex gap-[7px] flex-wrap" role="group" aria-label="Section">
        {['All', ...SECTIONS].map(sec => <Chip key={sec} active={psec === sec} onClick={() => setPsec(sec)}>{sec}{sec === 'All' ? '' : ` (${presets.filter((p: any) => sectionOf(p) === sec).length})`}</Chip>)}
      </div>
      {saved.length > 0 && (psec === 'All') && <div><h3 className="font-semibold mb-2">Your saved strategies</h3><div className="flex flex-wrap gap-2">{saved.filter((v:any)=>v.name.toLowerCase().includes(pq.toLowerCase())).map((v: any) => (
        <label key={v.id} className={`flex items-center gap-2 border rounded-pill px-3 py-1.5 cursor-pointer ${picked.includes('s:' + v.id) ? 'border-primary bg-nav-active' : 'border-line bg-surface'}`}>
          <input type="checkbox" checked={picked.includes('s:' + v.id)} onChange={() => toggle('s:' + v.id)} />{v.name} v{v.version}</label>))}</div></div>}
      <p className="text-chip text-muted">Each preset runs with its default settings. To tune one, use it as a template in the Strategy library or builder and save it, then it appears under your saved strategies.</p>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
        {shown.map((p: any) => { const on = picked.includes('p:' + p.id); return (
          <label key={p.id} className={`text-left border rounded-pill p-3 cursor-pointer flex gap-2 items-start ${on ? 'border-primary bg-nav-active' : 'border-line bg-surface hover:border-tab-line'}`}>
            <input type="checkbox" className="mt-1" checked={on} onChange={() => toggle('p:' + p.id)} />
            <span><span className="font-semibold block">{p.name}</span><span className="text-chip text-muted block">{p.family} · {p.mode === 'long_short' ? 'long and short' : 'long only'}</span><span className="text-base13 text-body block mt-1">{p.desc}</span></span>
          </label>); })}
      </div>
      {shown.length === 0 && <p className="text-body">No presets match that search.</p>}
    </div>);
}

export default function Wizard() {
  const app = useApp(); const { strategy, setStrategy, data, setData, evaluation, setEvaluation, asset, setAsset, presets, toast, ready } = app;
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [live, setLive] = useState(false);
  const [found, setFound] = useState<{ results: Asset[]; facets: any; live_error?: string } | null>(null);
  const [quality, setQuality] = useState<any>(null); const [qLoading, setQLoading] = useState(false); const [qError, setQError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [multi, setMulti] = useState(false);                         // run many strategies at once
  const [picked, setPicked] = useState<string[]>([]);                // 'p:<preset id>' or 's:<saved id>'
  const [pq, setPq] = useState(''); const [psec, setPsec] = useState('All');
  const [saved, setSaved] = useState<any[]>([]);
  useEffect(() => { api('/api/strategies').then(setSaved).catch(() => {}); }, []);
  const [job, setJob] = useState<{ id: string; progress: number; message: string; status: string } | null>(null);
  const [runError, setRunError] = useState<string | null>(null); const started = useRef(0); const [elapsed, setElapsed] = useState(0);

  useEffect(() => { const t = setTimeout(() => api(`/api/assets/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}&live=${live}`).then(setFound).catch(() => setFound({ results: [], facets: {} })), 250); return () => clearTimeout(t); }, [q, type, live]);
  useEffect(() => { if (!job || ['done', 'failed', 'cancelled'].includes(job.status)) return; const t = setInterval(() => setElapsed(Math.round((Date.now() - started.current) / 1000)), 500); return () => clearInterval(t); }, [job]);

  const [search,setSearch]=useState('');
  const [showAssets,setShowAssets]=useState(false);
  const [showRules,setShowRules]=useState(false);
  useEffect(()=>{if(multi&&!picked.length)setShowRules(true)},[multi,picked.length]);
  const [loadingRule,setLoadingRule]=useState(false);
  useEffect(()=>{setConfirmed(false)},[strategy,data,evaluation,picked,multi]);
  useEffect(()=>{setQuality(null)},[strategy.instrument,strategy.timeframe,data]);
  const matches=presets.filter(p=>[p.name,p.family,p.desc,p.section].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const [draftId,setDraftId]=useState('');
  const [pending,setPending]=useState('');
  const [finished,setFinished]=useState('');
  const [restoreError,setRestoreError]=useState('');
  const mounted=useRef(false);
  useEffect(()=>{
    if(!ready)return;
    mounted.current=true;
    let stopped=false;
    async function restore(){
      const hash=location.hash.slice(1);
      const requested=new URLSearchParams(location.search).get('draft')||(hash==='resume'?activeDraft():null);
      const id=requested||crypto.randomUUID();
      const done=completedPath(id);
      if(done){setFinished(done);return}
      const d=requested?readDraft(id):null;
      if((requested||hash==='resume')&&!d){setRestoreError('This draft is unavailable in this tab.');return}
      if(d){
        setStrategy(d.strategy);setData(d.data);setEvaluation(d.evaluation);setAsset(d.asset);
        const override=new URLSearchParams(location.search).get('mode');setMulti(override&&!d.pending?override==='multiple':d.multi);setPicked(d.picked);setPending(d.pending||'');
      }else if(!hash){
        setMulti(new URLSearchParams(location.search).get('mode')==='multiple');
        const fresh=await api('/api/strategies/from-preset',{method:'POST',body:{preset:'sma_crossover'}});
        if(stopped)return;
        setStrategy({...fresh.strategy,instrument:'',benchmark:null});setAsset(null);
        setData(DEFAULT_DATA);setEvaluation({mode:'single'});
      }
      const target=hash==='resume'?d?.step:STEPS.findIndex(([key])=>key===hash);
      const index=d?.pending||target===4&&(d?.strategy??strategy).instrument?4:1;
      history.replaceState(null,'','/new/?draft='+encodeURIComponent(id)+'#'+STEPS[index][0]);
      setStep(index);setDraftId(id);
    }
    restore().catch(e=>setRestoreError(e.message));
    return ()=>{stopped=true;mounted.current=false};
  },[ready]);
  useEffect(()=>{
    if(!draftId)return;
    const switchSetup=(e:Event)=>{
      if(pending)return;
      setShowRules((e as CustomEvent).detail);setMulti((e as CustomEvent).detail);
      const index=1;
      history.replaceState(null,'','#'+STEPS[index][0]);
      setStep(index);setConfirmed(false);
    };
    window.addEventListener('switch-setup',switchSetup);
    const readStep=()=>{
      if(new URLSearchParams(location.search).get('draft')!==draftId){location.reload();return}
      const index=STEPS.findIndex(([key])=>key===location.hash.slice(1));
      if(index>=0){setStep(pending||index===4?4:1);setConfirmed(false);window.scrollTo(0,0)}
    };
    window.addEventListener('popstate',readStep);
    return ()=>{window.removeEventListener('popstate',readStep);window.removeEventListener('switch-setup',switchSetup)}
  },[draftId,pending,strategy.instrument]);
  useEffect(()=>{
    if(!draftId||completedPath(draftId))return;
    const url=new URL(location.href);
    if(multi)url.searchParams.set('mode','multiple');else url.searchParams.delete('mode');
    url.searchParams.set('draft',draftId);
    if(url.href!==location.href)history.replaceState(null,'',url);
    window.dispatchEvent(new Event('setup-mode'));
    try{writeDraft(draftId,{step,multi,picked,strategy,data,asset,evaluation,pending})}
    catch{toast('Unable to save this draft in browser storage.','error')}
  },[draftId,step,multi,picked,strategy,data,asset,evaluation,pending]);
  useEffect(()=>{
    if(!pending||!draftId)return;
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>;
    async function poll(){
      try{
        const state=await api(multi?'/api/batches/'+pending:'/api/backtests/'+pending+'/status');
        if(stopped)return;
        setJob({id:pending,status:state.status,progress:state.progress,message:state.message});
        if(state.status==='done'){
          const path=(multi?'/batch/':'/results/')+'?id='+pending;
          completeDraft(draftId,path);router.replace(path);return;
        }
        if(['cancelled','failed'].includes(state.status)){setRunError(state.message);setPending('');return}
        timer=setTimeout(poll,700);
      }catch(e:any){if(!stopped){setRunError(e.message);setPending('');setJob(null)}}
    }
    started.current=Date.now();poll();
    return ()=>{stopped=true;clearTimeout(timer)};
  },[pending,draftId,multi]);
  if(finished)return <section className="p-5 grid gap-3"><h2 className="text-section font-semibold">This backtest is complete</h2>
    <Link className="text-primary underline" href={finished}>View results</Link>
    <a className="text-primary underline" href="/new/">Start fresh</a></section>;
  if(restoreError)return <div className="p-4"><Banner kind="info">{restoreError}</Banner><a className="underline" href="/new/">Start fresh</a> · <Link className="underline" href="/saved/">Run history</Link></div>;
  if (!ready||!draftId) return <Skeleton h={300} />;

  const instrumentKnown = !!strategy.instrument?.trim();
  const pick = (a: Asset) => { setShowAssets(false);setQ('');setAsset(a); setStrategy(s => ({ ...s, instrument: a.symbol })); setQuality(null); setQError(null); };
  const checkData = async () => {
    setQLoading(true); setQError(null); setQuality(null);
    try { const r = await api(`/api/assets/${encodeURIComponent(strategy.instrument)}/history?start=${data.start}&end=${data.end}&interval=${strategy.timeframe ?? '1d'}&provider=${data.provider}&adjusted=${data.adjusted}`); setQuality(r.quality); }
    catch (e: any) { setQError(e.message); } finally { setQLoading(false); }
  };
  const setCosts = (patch: Record<string, number>) => setStrategy(s => ({ ...s, costs: { ...s.costs, ...patch } }));
  const run = async () => {
    if(running||!confirmed||problem)return;
    setRunError(null);setElapsed(0);setConfirmed(false);
    setJob({id:'',progress:0,message:'Submitting',status:'queued'});
    try{
      const items=picked.map(k=>k.startsWith('p:')?{preset:k.slice(2)}:{saved_id:+k.slice(2)});
      const {id}=await api(multi?'/api/backtests/batch':'/api/backtests',{method:'POST',body:multi?{base:strategy,items,data,evaluation}:{strategy,data,evaluation}});
      writeDraft(draftId,{step,multi,picked,strategy,data,asset,evaluation,pending:id});
      if(mounted.current)setPending(id);
    }catch(e:any){setRunError(e.message);setJob(null)}
  };
  const running=!!pending||!!job&&!['failed','cancelled','done'].includes(job.status);

  const selectedNames=picked.map(k=>k.startsWith('p:')?presets.find(p=>p.id===k.slice(2))?.name:saved.find(v=>v.id===Number(k.slice(2)))?.name);
  const problem=!instrumentKnown?'Choose a stock or enter a symbol.':multi&&!picked.length?'Select at least one strategy.':
    multi&&selectedNames.some(v=>!v)?'Review unavailable strategies before running.':
    !(strategy.initial_capital>0)?'Enter a positive starting capital.':
    !data.start||!data.end||data.end<=data.start?'End date must follow the start date.':
    strategy.costs.commission_rate<0||strategy.costs.slippage_rate<0||strategy.leverage<1||!(strategy.position_sizing?.value>0)?'Check sizing, leverage and costs under Advanced settings.':'';
  const validRange=!!data.start&&!!data.end&&data.end>data.start;
  function move(index:number){
    if(running)return;
    if(step!==index)history.pushState(null,'','#'+STEPS[index][0]);
    setStep(index);setConfirmed(false);setRunError(null);window.scrollTo(0,0);
  }
  async function chooseRule(id:string,savedRule=false){
    setLoadingRule(true);
    try{
      const def=savedRule?saved.find(v=>v.id===Number(id)).definition:
        (await api('/api/strategies/from-preset',{method:'POST',body:{preset:id}})).strategy;
      setStrategy(prev=>({...def,instrument:prev.instrument||def.instrument,benchmark:prev.benchmark??def.benchmark,
        initial_capital:prev.initial_capital,costs:prev.costs,position_sizing:prev.position_sizing,
        leverage:prev.leverage,timeframe:prev.timeframe}));
      setShowRules(false);setSearch('');
    }catch(e:any){toast(e.message,'error')}finally{setLoadingRule(false)}
  }
  const summary=<div className="grid gap-3 min-w-0">
    <h3 className="text-section font-semibold">{multi?'Batch summary':'Run summary'}</h3>
    <dl className="grid gap-2 text-base13" aria-live="polite">
      {[
        ['Stock',strategy.instrument||'Choose a stock'],
        ['Strategy',multi?picked.length+' selected':strategy.name],
        ['Capital',inr(strategy.initial_capital)+(multi?' per run':'')],
        ['Period',data.start+' → '+data.end],
        ['Bars',strategy.timeframe+' · '+(data.adjusted?'Adjusted':'Unadjusted')],
        ['Evaluation',evaluation.mode==='split'?'60 / 20 / 20 split':'Single period'],
        ['Costs per side',Number((strategy.costs.commission_rate*100).toFixed(4))+'% fee + '+Number((strategy.costs.slippage_rate*100).toFixed(4))+'% slippage'],
        ['Position size',strategy.position_sizing?.value+' · '+strategy.position_sizing?.method?.replaceAll('_',' ')],
        ['Leverage',strategy.leverage+'×'],['Benchmark',strategy.benchmark||'None'],['Provider',data.provider]
      ].map(([k,v])=><div key={k} className="flex justify-between gap-3 border-b border-line pb-2"><dt className="text-muted shrink-0">{k}</dt><dd className="text-right break-words min-w-0">{v}</dd></div>)}
    </dl>
    {multi&&picked.length>0&&<details open={step===4}><summary className="cursor-pointer">Selected strategies ({picked.length})</summary><ul className="max-h-44 overflow-auto">{selectedNames.map((name,i)=><li key={picked[i]} className="py-1 text-base13">{name||'Unavailable'}</li>)}</ul></details>}
    {problem&&<p role="status" className="text-base13 text-warn">{problem}</p>}
  </div>;
  const runBlock = !instrumentKnown ? 'Choose an asset first.' : !validRange ? 'Fix the dates first.' : problem ? problem : !(strategy.initial_capital>0) ? 'Enter starting capital above zero.' : multi && !picked.length ? 'Select at least one strategy.' : !confirmed ? 'Tick the confirmation to continue.' : '';
  return <Card><div className="p-4 lg:p-6 grid grid-cols-1 gap-5">
    <Modes mode={multi?'multiple':'single'} disabled={running} choose={multiple=>{setShowRules(multiple);setMulti(multiple);move(1)}}/>
    {step!==4?<div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_285px] xl:grid-cols-[minmax(0,1fr)_330px] items-start">
      <section className="grid grid-cols-1 gap-4">
        <h2 className="text-section font-semibold">2. Configure your backtest</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Field label="Stock"><button type="button" aria-label="Choose stock" aria-expanded={showAssets||!instrumentKnown} className="text-left w-full border border-line rounded-btn p-2 flex justify-between" onClick={()=>setShowAssets(!showAssets)}>{strategy.instrument||'Search stocks'}<span>▾</span></button></Field>
          </div>
          <div>
            <Field label={multi?'Strategies':'Strategy'}><button type="button" aria-label="Choose strategies" aria-expanded={showRules||multi&&!picked.length} className="w-full text-left border border-line rounded-btn p-2 flex justify-between" onClick={()=>setShowRules(!showRules)}>{multi?picked.length+' selected':strategy.name}<span>▾</span></button></Field>
          </div>
        </div>
        {(showAssets||!instrumentKnown)&&<div className="grid grid-cols-1 gap-2 border border-line p-3 rounded-pill">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-2">
            <Field label="Search by symbol or name"><Input value={q} placeholder="e.g. RELIANCE or Nifty" onChange={e => setQ(e.target.value)} /></Field>
            <Field label="Type"><Select value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{(found?.facets?.type ?? []).map((t: string) => <option key={t}>{t}</option>)}</Select></Field>
          </div>
          <div className="border border-line max-h-40 overflow-auto divide-y divide-line" role="listbox" aria-label="Assets">
            {found == null ? <div className="p-3"><Skeleton h={20} /></div> : found.results.length === 0 ? <p className="p-4 text-body">No match in the built-in list. Any company works: type its Yahoo Finance symbol in 'Selected symbol' below (NSE stocks end in .NS, BSE in .BO, e.g. TATAMOTORS.NS).</p> :
              found.results.map(a => (
                <button key={a.symbol} role="option" aria-selected={asset?.symbol === a.symbol} onClick={() => pick(a)} className={`w-full text-left px-3 py-2 grid grid-cols-[minmax(0,1fr)_auto] sm:flex sm:flex-wrap gap-x-3 gap-y-1 items-center hover:bg-canvas ${asset?.symbol === a.symbol ? 'bg-nav-active' : ''}`}>
                  <span className="font-semibold sm:w-[110px] shrink-0 break-all">{a.symbol}</span><span className="sm:flex-1 sm:min-w-[110px] max-sm:row-start-2 max-sm:col-span-full break-words text-body">{a.name}</span>
                  <span className="text-chip text-muted">{a.type}{a.exchange ? ` · ${a.exchange}` : ''}</span>{a.tradable === false && <Chip className="max-sm:col-span-full">Index, not directly tradable</Chip>}
                </button>))}
          </div>
            <Field label="Selected symbol" helper="You can also type a symbol here."><Input value={strategy.instrument ?? ''} onChange={e => { setShowAssets(true);setStrategy(s => ({ ...s, instrument: e.target.value.trim().toUpperCase() })); setAsset(null); }} /></Field>

          <div><Button onClick={()=>setShowAssets(false)} disabled={!instrumentKnown}>Use symbol</Button></div>
        </div>}
          {asset?.note && <Banner kind="info">{asset.note}</Banner>}
          {asset?.tradable === false && <Banner kind="warn">This is an index. It can be backtested as a price series, but you cannot buy it directly; real trading would need an ETF or futures with their own costs.</Banner>}

        {(showRules||multi&&!picked.length)&&<div className="border border-line p-3 rounded-pill grid grid-cols-1 gap-3">
        {multi?<MultiPicker presets={presets} saved={saved} picked={picked} setPicked={setPicked} pq={pq} setPq={setPq} psec={psec} setPsec={setPsec}/>:<>
          <Input type="search" aria-label="Search strategies" placeholder="Search saved strategies and presets" value={search} onChange={e=>setSearch(e.target.value)}/>
          <div className="max-h-60 overflow-y-auto grid divide-y divide-line">
            {saved.filter(v=>v.name.toLowerCase().includes(search.toLowerCase())).map(v=><button disabled={loadingRule} className="p-2 text-left hover:bg-canvas" key={v.id} onClick={()=>chooseRule(String(v.id),true)}>{v.name} · Saved v{v.version}</button>)}
            {matches.map(p=><button disabled={loadingRule} className="p-2 text-left hover:bg-canvas" key={p.id} onClick={()=>chooseRule(p.id)}><strong>{p.name}</strong><span className="block text-muted text-chip">{p.family} · {p.desc}</span></button>)}
            {!matches.length&&<p>No matching presets</p>}
          </div>
        </>}
        <div className="flex justify-between gap-2"><Link href="/builder/" className="text-primary underline">Open strategy builder</Link><Button onClick={()=>setShowRules(false)}>Done</Button></div>
        </div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            <Field label="Starting capital" helper={inr(strategy.initial_capital)}><Input type="number" min={1} value={strategy.initial_capital ?? ''} onChange={e => setStrategy(s => ({ ...s, initial_capital: +e.target.value }))} /></Field>
            <Field label="Start date"><Input type="date" value={data.start} onChange={e => setData({ start: e.target.value })} /></Field>
            <Field label="End date" error={validRange ? undefined : 'End must be after start.'}><Input type="date" value={data.end} onChange={e => setData({ end: e.target.value })} /></Field>
        </div>
        <details className="border border-line rounded-pill p-3">
          <summary className="cursor-pointer font-semibold">Advanced settings · sizing, costs and data</summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <Field label="Sizing method"><Select value={strategy.position_sizing?.method} onChange={e => setStrategy(s => ({ ...s, position_sizing: { ...s.position_sizing, method: e.target.value } }))}>
              <option value="percent_equity">Percent of equity</option><option value="percent_cash">Percent of cash</option><option value="fixed_units">Fixed shares</option><option value="fixed_cash">Fixed rupee amount</option><option value="risk_per_trade">Risk per trade</option></Select></Field>
            <Field label="Size value"><Input type="number" value={strategy.position_sizing?.value ?? ''} onChange={e => setStrategy(s => ({ ...s, position_sizing: { ...s.position_sizing, value: +e.target.value } }))} /></Field>
            <Field label="Commission per side" helper="Brokerage, STT and other charges rolled into one rate."><Input type="number" step="any" suffix="%" value={+((strategy.costs?.commission_rate ?? 0) * 100).toFixed(4)} onChange={e => setCosts({ commission_rate: +e.target.value / 100 })} /></Field>
            <Field label="Slippage per side"><Input type="number" step="any" suffix="%" value={+((strategy.costs?.slippage_rate ?? 0) * 100).toFixed(4)} onChange={e => setCosts({ slippage_rate: +e.target.value / 100 })} /></Field>
            <Field label="Leverage" helper="1 means none."><Input type="number" min={1} step="any" value={strategy.leverage ?? 1} onChange={e => setStrategy(s => ({ ...s, leverage: +e.target.value }))} /></Field>
            <Field label="Benchmark (optional)" helper="Used for comparison and for beta, alpha and relative strength."><Input value={strategy.benchmark ?? ''} placeholder="^NSEI" onChange={e => setStrategy(s => ({ ...s, benchmark: e.target.value.trim() || null }))} /></Field>
            <Field label="Data provider"><Select value={data.provider} onChange={e => { setData({ provider: e.target.value }); setQuality(null); }}>
              <option value="yfinance">Yahoo Finance (yfinance)</option><option value="csv">Manual CSV (data/manual_csv)</option><option value="synthetic_demo">Synthetic demo data (interface testing only)</option></Select></Field>
            <Field label="Bar size"><Select value={strategy.timeframe ?? '1d'} onChange={e => setStrategy(s => ({ ...s, timeframe: e.target.value }))}><option value="1m">1 minute</option><option value="5m">5 minutes</option><option value="15m">15 minutes</option><option value="30m">30 minutes</option><option value="1h">Hourly</option><option value="1d">Daily</option><option value="1wk">Weekly</option><option value="1mo">Monthly</option></Select></Field>
            <Field label="Prices"><Select value={String(data.adjusted)} onChange={e => setData({ adjusted: e.target.value === 'true' })}><option value="true">Adjusted for splits and dividends</option><option value="false">Unadjusted</option></Select></Field>
            <label className="flex items-center gap-2 text-base13 h-[31px]"><input type="checkbox" checked={live} onChange={e => setLive(e.target.checked)} />Also search Yahoo Finance (all listed companies)</label>
          </div>
          {found?.live_error && <Banner kind="warn">{found.live_error}</Banner>}
          <div><Button disabled={!instrumentKnown || qLoading} why="Choose an asset first." onClick={checkData}>{qLoading ? 'Checking…' : 'Check data quality'}</Button></div>
          {qError && <Banner kind="error" title="Data could not be loaded">{qError} No substitute data was used.</Banner>}
          {quality && <DataQualityPanel quality={quality} />}
        </details>
          <fieldset className="grid gap-2"><legend className="text-base13 text-body mb-1">How to evaluate</legend>
            {[['single', 'Single exploratory backtest', 'One run over the whole period. Not independent validation if you chose the rules after seeing this period.'],
              ['split', 'Train / validation / test split (60 / 20 / 20)', 'Three chronological segments with rules fixed in advance. Look at the test segment once, at the very end.']].map(([v, t, d]) => (
              <label key={v} className="flex gap-2 items-start border border-line rounded-pill p-3"><input type="radio" name="eval" checked={evaluation.mode === v} onChange={() => setEvaluation({ mode: v })} /><span><strong>{t}</strong><br /><span className="text-muted">{d}</span></span></label>))}
            <label className="flex gap-2 items-start border border-line rounded-pill p-3 opacity-50"><input type="radio" disabled /><span><strong>Walk-forward</strong><br /><span>Available in a later phase.</span></span></label>
          </fieldset>
      </section>
      <aside className="grid gap-4 bg-canvas rounded-pill p-4 lg:sticky lg:top-4">
        {summary}
        <Button variant="primary" disabled={!!problem||loadingRule} onClick={()=>move(4)}>Review and run</Button>
      </aside>
      <div className="lg:hidden sticky bottom-0 bg-surface border-t border-line p-2 flex justify-between items-center gap-2">
        <span className="text-chip truncate">{strategy.instrument||'Select stock'} · {multi?picked.length+' selected':strategy.name} · {inr(strategy.initial_capital)}</span>
        <Button disabled={!!problem||loadingRule} onClick={()=>move(4)}>Review</Button>
      </div>
    </div>:<section className="grid grid-cols-1 gap-4 max-w-[840px]">
      <h2 className="text-section font-semibold">3. Review and run</h2>
      {summary}
      <div><Button disabled={running} onClick={()=>move(1)}>Edit settings</Button></div>
      <Banner kind="info">This preview replays synthetic results. No live orders or market data.</Banner>
          {multi && <Banner kind="warn" title="Testing many strategies on the same data">The more strategies you try on the same prices, the more likely one looks good purely by luck. Do not simply pick the top result: choose 'Train / validation / test split' in the evaluation step, select on the validation window and look at the test window once.</Banner>}
          <label className="flex gap-2 items-start text-base13"><input type="checkbox" className="mt-1" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
            I understand that these settings, including costs and the evaluation mode, define the result and that past simulated performance does not predict future results.</label>
          {runError && <Banner kind="error" title="The backtest did not finish">{runError}</Banner>}
          {job && running && <div role="status" aria-live="polite" className="grid gap-2"><ProgressBar value={job.progress} /><div className="flex items-center gap-3 text-base13 text-body"><span>{job.message}</span><span className="text-muted num">{elapsed}s</span><span className="flex-1" />
            <Button variant="danger" disabled={!job.id} onClick={() => api(multi ? `/api/batches/${job.id}/cancel` : `/api/backtests/${job.id}/cancel`, { method: 'POST' })}>Cancel</Button></div></div>}
          <div><Button variant="primary" form disabled={!!problem||!confirmed || !(strategy.initial_capital>0) || running || !instrumentKnown || !validRange || (multi && picked.length === 0)} why={runBlock} onClick={run}>{running ? 'Running…' : multi ? `Run ${picked.length} backtests` : 'Run backtest'}</Button>{runBlock&&!running&&<p className="m-0 mt-1 text-chip text-muted">{runBlock}</p>}</div>
    </section>}
  </div></Card>;
}
