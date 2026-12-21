'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banner, Button, Card, Chip, Field, Input, ProgressBar, Section, Select, Skeleton, SyntheticRibbon, Tabs } from '@/components/ui';
import { DataQualityPanel } from '@/components/DataQuality';
import { api } from '@/lib/api';
import { activeDraft,readDraft,writeDraft,completeDraft,completedPath } from '@/lib/draft';
import { useApp, DEFAULT_DATA } from '@/lib/state';
import { inr } from '@/lib/format';
import type { Asset } from '@/lib/types';

const STEPS = [['asset', 'Asset'], ['strategy', 'Strategy'], ['capital', 'Capital and costs'], ['period', 'Evaluation period'], ['review', 'Review and run']];

const SECTIONS = ['Indicator strategies', 'Candlestick strategies', 'Rule templates'];

function MultiPicker({ presets, saved, picked, setPicked, pq, setPq, psec, setPsec }: any) {
  const sectionOf = (p: any) => p.section ?? 'Indicator strategies';
  const shown = presets.filter((p: any) => (psec === 'All' || sectionOf(p) === psec) && (!pq || `${p.name} ${p.family} ${p.desc}`.toLowerCase().includes(pq.toLowerCase())));
  const toggle = (k: string) => setPicked((x: string[]) => (x.includes(k) ? x.filter(y => y !== k) : [...x, k]));
  const addAll = (keys: string[]) => setPicked((x: string[]) => [...x, ...keys.filter(k => !x.includes(k))]);
  const allKeys = [...presets.map((p: any) => 'p:' + p.id), ...saved.map((v: any) => 's:' + v.id)];
  const shownKeys = shown.map((p: any) => 'p:' + p.id);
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
      {saved.length > 0 && (psec === 'All') && !pq && <div><h3 className="font-semibold mb-2">Your saved strategies</h3><div className="flex flex-wrap gap-2">{saved.map((v: any) => (
        <label key={v.id} className={`flex items-center gap-2 border rounded-pill px-3 py-1.5 cursor-pointer ${picked.includes('s:' + v.id) ? 'border-primary bg-nav-active' : 'border-line bg-surface'}`}>
          <input type="checkbox" checked={picked.includes('s:' + v.id)} onChange={() => toggle('s:' + v.id)} />{v.name} v{v.version}</label>))}</div></div>}
      <p className="text-chip text-muted">Each preset runs with its default settings. To tune one, use it as a template in the Strategy library or builder and save it, then it appears under your saved strategies.</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
  const [limit,setLimit]=useState(9);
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
        setMulti(d.multi);setPicked(d.picked);setPending(d.pending||'');
      }else if(!hash){
        setMulti(new URLSearchParams(location.search).get('mode')==='multiple');
        const fresh=await api('/api/strategies/from-preset',{method:'POST',body:{preset:'sma_crossover'}});
        if(stopped)return;
        setStrategy({...fresh.strategy,instrument:'',benchmark:null});setAsset(null);
        setData(DEFAULT_DATA);setEvaluation({mode:'single'});
      }
      const target=hash==='resume'?d?.step:STEPS.findIndex(([key])=>key===hash);
      const index=d?.pending?4:(d?.strategy??strategy).instrument&&target!=null&&target>0&&target<STEPS.length?target:0;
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
      setMulti((e as CustomEvent).detail);
      const index=strategy.instrument?1:0;
      history.replaceState(null,'','#'+STEPS[index][0]);
      setStep(index);setConfirmed(false);
    };
    window.addEventListener('switch-setup',switchSetup);
    const readStep=()=>{
      if(new URLSearchParams(location.search).get('draft')!==draftId){location.reload();return}
      const index=STEPS.findIndex(([key])=>key===location.hash.slice(1));
      if(index>=0){setStep(index);setConfirmed(false);window.scrollTo(0,0)}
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
  const move=(next:number)=>{
    if(running)return;
    const issue=next>0&&!strategy.instrument?.trim()?0:next>1&&multi&&!picked.length?1:next>2&&!(strategy.initial_capital>0)?2:next>3&&!validRange?3:-1;
    if(issue>=0)toast(['Choose an asset first.','Choose at least one strategy.','Enter positive capital.','Check the date range.'][issue],'error');
    const index=issue>=0?issue:next;
    if(index!==step)history.pushState(null,'','#'+STEPS[index][0]);
    setStep(index);setConfirmed(false);
    window.scrollTo(0,0);
  };
  if(finished)return <section className="p-5 grid gap-3"><h2 className="text-section font-semibold">This backtest is complete</h2>
    <Link className="text-primary underline" href={finished}>View results</Link>
    <a className="text-primary underline" href="/new/">Start fresh</a></section>;
  if(restoreError)return <div className="p-4"><Banner kind="info">{restoreError}</Banner><a className="underline" href="/new/">Start fresh</a> · <Link className="underline" href="/saved/">Run history</Link></div>;
  if (!ready||!draftId) return <Skeleton h={300} />;
  const synthetic = data.provider === 'synthetic_demo';
  const instrumentKnown = !!strategy.instrument?.trim();
  const pick = (a: Asset) => { setAsset(a); setStrategy(s => ({ ...s, instrument: a.symbol })); setQuality(null); setQError(null); };
  const checkData = async () => {
    setQLoading(true); setQError(null); setQuality(null);
    try { const r = await api(`/api/assets/${encodeURIComponent(strategy.instrument)}/history?start=${data.start}&end=${data.end}&interval=${strategy.timeframe ?? '1d'}&provider=${data.provider}&adjusted=${data.adjusted}`); setQuality(r.quality); }
    catch (e: any) { setQError(e.message); } finally { setQLoading(false); }
  };
  const setCosts = (patch: Record<string, number>) => setStrategy(s => ({ ...s, costs: { ...s.costs, ...patch } }));
  const run = async () => {
    if(running)return;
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
  const stepDone = [instrumentKnown, multi ? picked.length > 0 : !!strategy.entry_rules?.conditions?.length, strategy.initial_capital > 0, !!data.start && !!data.end, false];
  const cur = STEPS[step][0];
  const validRange = data.start && data.end && data.end > data.start;

  return (
    <Card>
      {synthetic && <SyntheticRibbon />}
      <Tabs tabs={STEPS.map(([id, label], i) => ({ id, label: `${i + 1}. ${label}`, done: stepDone[i] && i < step }))} active={cur} onChange={id => move(STEPS.findIndex(s => s[0] === id))} />
      <div className="p-4 lg:pl-[22px] lg:pr-[56px] grid gap-5 max-w-[980px]">
        {cur === 'asset' && <>
          <Section title="Choose an asset" />
          <div className="grid sm:grid-cols-[1fr_180px_auto] gap-3 items-end">
            <Field label="Search by symbol or name"><Input value={q} placeholder="e.g. RELIANCE or Nifty" onChange={e => setQ(e.target.value)} /></Field>
            <Field label="Type"><Select value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{(found?.facets?.type ?? []).map((t: string) => <option key={t}>{t}</option>)}</Select></Field>
            <label className="flex items-center gap-2 text-base13 h-[31px]"><input type="checkbox" checked={live} onChange={e => setLive(e.target.checked)} />Also search Yahoo Finance (all listed companies)</label>
          </div>
          {found?.live_error && <Banner kind="warn">{found.live_error}</Banner>}
          <div className="border border-line max-h-[300px] overflow-auto divide-y divide-line" role="listbox" aria-label="Assets">
            {found == null ? <div className="p-3"><Skeleton h={20} /></div> : found.results.length === 0 ? <p className="p-4 text-body">No match in the built-in list. Any company works: type its Yahoo Finance symbol in 'Selected symbol' below (NSE stocks end in .NS, BSE in .BO, e.g. TATAMOTORS.NS).</p> :
              found.results.map(a => (
                <button key={a.symbol} role="option" aria-selected={asset?.symbol === a.symbol} onClick={() => pick(a)} className={`w-full text-left px-3 py-2 flex gap-3 items-center hover:bg-canvas ${asset?.symbol === a.symbol ? 'bg-nav-active' : ''}`}>
                  <span className="font-semibold w-[150px] shrink-0 truncate">{a.symbol}</span><span className="flex-1 truncate text-body">{a.name}</span>
                  <span className="text-chip text-muted">{a.type}{a.exchange ? ` · ${a.exchange}` : ''}</span>{a.tradable === false && <Chip>Index, not directly tradable</Chip>}
                </button>))}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Selected symbol" helper="Typed symbols go to the data provider unchanged. Check what they represent."><Input value={strategy.instrument ?? ''} onChange={e => { setStrategy(s => ({ ...s, instrument: e.target.value.trim() })); setAsset(null); }} /></Field>
            <Field label="Benchmark (optional)" helper="Used for comparison and for beta, alpha and relative strength."><Input value={strategy.benchmark ?? ''} placeholder="^NSEI" onChange={e => setStrategy(s => ({ ...s, benchmark: e.target.value.trim() || null }))} /></Field>
            <Field label="Data provider"><Select value={data.provider} onChange={e => { setData({ provider: e.target.value }); setQuality(null); }}>
              <option value="yfinance">Yahoo Finance (yfinance)</option><option value="csv">Manual CSV (data/manual_csv)</option><option value="synthetic_demo">Synthetic demo data (interface testing only)</option></Select></Field>
            <Field label="Bar size"><Select value={strategy.timeframe ?? '1d'} onChange={e => setStrategy(s => ({ ...s, timeframe: e.target.value }))}><option value="1m">1 minute</option><option value="5m">5 minutes</option><option value="15m">15 minutes</option><option value="30m">30 minutes</option><option value="1h">Hourly</option><option value="1d">Daily</option><option value="1wk">Weekly</option><option value="1mo">Monthly</option></Select></Field>
          </div>
          {asset?.note && <Banner kind="info">{asset.note}</Banner>}
          {asset?.tradable === false && <Banner kind="warn">This is an index. It can be backtested as a price series, but you cannot buy it directly; real trading would need an ETF or futures with their own costs.</Banner>}
          <div><Button disabled={!instrumentKnown || qLoading} why="Choose an asset first." onClick={checkData}>{qLoading ? 'Checking…' : 'Check data quality'}</Button></div>
          {qError && <Banner kind="error" title="Data could not be loaded">{qError} No substitute data was used.</Banner>}
          {quality && <DataQualityPanel quality={quality} />}
        </>}

        {cur === 'strategy' && <>
          <Section title="Choose a strategy" right={<Link href="/builder/" className="text-primary underline text-base13">Open strategy builder</Link>} />
          <div className="flex gap-2 flex-wrap items-center" role="group" aria-label="How many strategies">
            <Chip active={!multi} onClick={() => setMulti(false)}>One strategy</Chip>
            <Chip active={multi} onClick={() => setMulti(true)}>Several strategies at once{multi && picked.length > 0 ? ` (${picked.length} selected)` : ''}</Chip>
          </div>
          {!multi && <p className="text-body">Current: <strong>{strategy.name}</strong>{strategy.preset ? ` (unchanged preset: ${strategy.preset})` : ' (your own rules)'}. Backtests use exactly the rules shown in the builder. Pick a saved strategy or a preset below, or edit the rules in the builder.</p>}
          {multi && <MultiPicker presets={presets} saved={saved} picked={picked} setPicked={setPicked} pq={pq} setPq={setPq} psec={psec} setPsec={setPsec} />}
          {!multi && saved.length > 0 && <div><h3 className="font-semibold mb-2">Your saved strategies</h3><div className="flex flex-wrap gap-2">{saved.map(sv => (
            <Button key={sv.id} onClick={async () => { try { const r = await api(`/api/strategies/${sv.id}`); setStrategy(s => ({ ...r.definition, instrument: s.instrument || r.definition.instrument, benchmark: r.definition.benchmark ?? s.benchmark })); toast(`Loaded ${sv.name} v${sv.version}.`); } catch (e: any) { toast(e.message, 'error'); } }}>{sv.name} v{sv.version}</Button>))}</div></div>}
          {!multi && <><Input type="search" aria-label="Search presets" placeholder={`Search ${presets.length} presets by name, family or rule`} value={search} onChange={e=>{setSearch(e.target.value);setLimit(9)}}/>
          {!matches.length&&<p>No matching presets. <button className="text-primary underline" onClick={()=>setSearch('')}>Clear search</button></p>}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {matches.slice(0,limit).map(p => (
              <button key={p.id} onClick={() => app.loadPreset(p.id).then(() => toast(`Loaded ${p.name}.`)).catch(e => toast(e.message, 'error'))}
                className={`text-left border rounded-pill p-3 hover:border-tab-line ${strategy.preset === p.id ? 'border-primary bg-nav-active' : 'border-line bg-surface'}`}>
                <div className="font-semibold">{p.name}</div><div className="text-chip text-muted">{p.section ? `${p.section} · ` : ''}{p.family}</div><div className="text-base13 text-body mt-1">{p.desc}</div></button>))}
          </div>{matches.length>limit&&<Button onClick={()=>setLimit(limit+12)}>Show more ({matches.length-limit} remaining)</Button>}</>}
          <div className="border border-line rounded-pill p-3 text-muted" aria-disabled>
            <strong>Advanced strategy (Python plugin)</strong> is not available in this version. Custom code is never executed; use the no-code builder instead.</div>
        </>}

        {cur === 'capital' && <>
          <Section title="Capital, sizing and costs" />
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Starting capital" helper={inr(strategy.initial_capital)}><Input type="number" min={1} value={strategy.initial_capital ?? ''} onChange={e => setStrategy(s => ({ ...s, initial_capital: +e.target.value }))} /></Field>
            <Field label="Sizing method"><Select value={strategy.position_sizing?.method} onChange={e => setStrategy(s => ({ ...s, position_sizing: { ...s.position_sizing, method: e.target.value } }))}>
              <option value="percent_equity">Percent of equity</option><option value="percent_cash">Percent of cash</option><option value="fixed_units">Fixed shares</option><option value="fixed_cash">Fixed rupee amount</option><option value="risk_per_trade">Risk per trade</option></Select></Field>
            <Field label="Size value"><Input type="number" value={strategy.position_sizing?.value ?? ''} onChange={e => setStrategy(s => ({ ...s, position_sizing: { ...s.position_sizing, value: +e.target.value } }))} /></Field>
            <Field label="Commission per side" helper="Brokerage, STT and other charges rolled into one rate."><Input type="number" step="any" suffix="%" value={+((strategy.costs?.commission_rate ?? 0) * 100).toFixed(4)} onChange={e => setCosts({ commission_rate: +e.target.value / 100 })} /></Field>
            <Field label="Slippage per side"><Input type="number" step="any" suffix="%" value={+((strategy.costs?.slippage_rate ?? 0) * 100).toFixed(4)} onChange={e => setCosts({ slippage_rate: +e.target.value / 100 })} /></Field>
            <Field label="Leverage" helper="1 means none."><Input type="number" min={1} step="any" value={strategy.leverage ?? 1} onChange={e => setStrategy(s => ({ ...s, leverage: +e.target.value }))} /></Field>
          </div>
        </>}

        {cur === 'period' && <>
          <Section title="Evaluation period" />
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Start date"><Input type="date" value={data.start} onChange={e => setData({ start: e.target.value })} /></Field>
            <Field label="End date" error={validRange ? undefined : 'End must be after start.'}><Input type="date" value={data.end} onChange={e => setData({ end: e.target.value })} /></Field>
            <Field label="Prices"><Select value={String(data.adjusted)} onChange={e => setData({ adjusted: e.target.value === 'true' })}><option value="true">Adjusted for splits and dividends</option><option value="false">Unadjusted</option></Select></Field>
          </div>
          <fieldset className="grid gap-2"><legend className="text-base13 text-body mb-1">How to evaluate</legend>
            {[['single', 'Single exploratory backtest', 'One run over the whole period. Not independent validation if you chose the rules after seeing this period.'],
              ['split', 'Train / validation / test split (60 / 20 / 20)', 'Three chronological segments with rules fixed in advance. Look at the test segment once, at the very end.']].map(([v, t, d]) => (
              <label key={v} className="flex gap-2 items-start border border-line rounded-pill p-3"><input type="radio" name="eval" checked={evaluation.mode === v} onChange={() => setEvaluation({ mode: v })} /><span><strong>{t}</strong><br /><span className="text-muted">{d}</span></span></label>))}
            <label className="flex gap-2 items-start border border-line rounded-pill p-3 opacity-50"><input type="radio" disabled /><span><strong>Walk-forward</strong><br /><span>Available in a later phase.</span></span></label>
          </fieldset>
        </>}

        {cur === 'review' && <>
          <Section title="Review and run" />
          <div className="border border-line text-[13px]"><table className="w-full"><tbody>
            {([['Asset', `${strategy.instrument || 'none chosen'}${strategy.benchmark ? `, benchmark ${strategy.benchmark}` : ''}`], ['Strategy', multi ? `${picked.length} strategies, each with its own default settings (asset, capital and costs below apply to all)` : strategy.name], ['Period', `${data.start} to ${data.end}, ${({ '1m': '1-minute', '5m': '5-minute', '15m': '15-minute', '30m': '30-minute', '1h': 'hourly', '1d': 'daily', '1wk': 'weekly', '1mo': 'monthly' } as Record<string, string>)[strategy.timeframe ?? '1d'] ?? strategy.timeframe} bars, ${data.adjusted ? 'adjusted' : 'unadjusted'}`],
              ['Capital', inr(strategy.initial_capital)], ['Costs per side', `commission ${(strategy.costs.commission_rate * 100).toFixed(3)}%, slippage ${(strategy.costs.slippage_rate * 100).toFixed(3)}%`],
              ['Evaluation', evaluation.mode === 'split' ? 'Train / validation / test split' : 'Single exploratory backtest'], ['Data provider', data.provider]] as [string, string][]).map(([k, v]) => (
              <tr key={k}><th scope="row" className="text-left font-normal text-muted px-3 h-8 border-b border-line w-[180px]">{k}</th><td className="px-3 border-b border-line">{v}</td><td className="pr-2"><button disabled={running} aria-label={'Edit '+k} className="text-primary underline" onClick={()=>move(({Asset:0,Strategy:1,Capital:2,'Costs per side':2} as Record<string,number>)[k]??3)}>Edit</button></td></tr>))}
          </tbody></table></div>
          {multi && <Banner kind="warn" title="Testing many strategies on the same data">The more strategies you try on the same prices, the more likely one looks good purely by luck. Do not simply pick the top result: choose 'Train / validation / test split' in the evaluation step, select on the validation window and look at the test window once.</Banner>}
          <Banner kind="info">Signals use completed bars and orders fill at the next bar's open. This is a historical simulation for research, not a forecast, and it places no real orders.</Banner>
          {synthetic && <Banner kind="warn">Synthetic data is random and for interface testing only. Preview results are stored in this browser only.</Banner>}
          <label className="flex gap-2 items-start text-base13"><input type="checkbox" className="mt-1" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
            I understand that these settings, including costs and the evaluation mode, define the result and that past simulated performance does not predict future results.</label>
          {runError && <Banner kind="error" title="The backtest did not finish">{runError}</Banner>}
          {job && running && <div role="status" aria-live="polite" className="grid gap-2"><ProgressBar value={job.progress} /><div className="flex items-center gap-3 text-base13 text-body"><span>{job.message}</span><span className="text-muted num">{elapsed}s</span><span className="flex-1" />
            <Button variant="danger" disabled={!job.id} onClick={() => api(multi ? `/api/batches/${job.id}/cancel` : `/api/backtests/${job.id}/cancel`, { method: 'POST' })}>Cancel</Button></div></div>}
          <div><Button variant="primary" form disabled={!confirmed || !(strategy.initial_capital>0) || running || !instrumentKnown || !validRange || (multi && picked.length === 0)} why={!instrumentKnown ? 'Choose an asset first.' : !validRange ? 'Fix the dates first.' : 'Tick the confirmation to continue.'} onClick={run}>{running ? 'Running…' : multi ? `Run ${picked.length} backtests` : 'Run backtest'}</Button></div>
        </>}

        <div className="sticky bottom-0 z-10 bg-surface flex flex-wrap items-center gap-2 py-3 border-t border-line">
          <Button disabled={step === 0 || running} onClick={() => move(step-1)}>Back</Button>
          {step < STEPS.length - 1 && <Button variant="primary" disabled={(step === 0 && !instrumentKnown) } why="Choose an asset first." onClick={() => move(step+1)}>Next</Button>}
          {step<4&&<Button onClick={()=>move(4)}>Review settings</Button>}
          <span className="ml-auto text-chip text-muted">Step {step+1} of 5</span>
        </div>
      </div>
    </Card>
  );
}
