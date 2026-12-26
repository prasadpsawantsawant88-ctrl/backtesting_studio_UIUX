'use client';
import {workspace} from "@/lib/workspace";
import Link from 'next/link';
import {useBook,identity} from '@/lib/portfolio';
import {supported} from '@/lib/signals';
import {describe} from '@/lib/ruleSummary';
import {LibraryTrack} from '@/components/Tracker';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banner, Button, Card, Chip, Input, Select, Section, Loading } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import type { Preset, Strategy } from '@/lib/types';
import { dateOnly, ret, ratio } from '@/lib/format';

const SECTIONS = ['Indicator strategies', 'Candlestick strategies', 'Rule templates'];
const BLURB: Record<string, string> = {
  'Indicator strategies': 'Rules built from moving averages, oscillators, volatility, volume and price-structure indicators.',
  'Candlestick strategies': 'Rules that trigger on candlestick patterns (a bar or a few bars with a recognisable shape), alone or combined with a trend, volume, RSI or VWAP filter. All thresholds are percentages you can edit.',
  'Rule templates': 'Blank-ish starting points for your own percentage, price-level or volatility rules.',
};

function PresetCard({ p, vals, setVals, use }: { p: Preset; vals: Record<string, Record<string, number>>; setVals: any; use: (id: string, run?: boolean) => void }) {
  return (
    <article className="border border-line rounded-card p-4 flex flex-col gap-2 bg-surface">
      <div><h3 className="font-semibold">{p.name}</h3><div className="text-chip text-muted">{p.family} · {p.mode === 'long_short' ? 'long and short' : 'long only'} · {p.frequency}</div></div>
      <p className="text-base13 text-body">{p.desc}</p>
      {p.params.length > 0 && <div className="grid grid-cols-2 gap-2">{p.params.filter(x => typeof x.default === 'number').map(x => (
        <label key={x.name} className="text-chip text-muted">{x.name}<Input type="number" min={x.min} max={x.max} step={x.step} value={vals[p.id]?.[x.name] ?? (x.default as number)} onChange={e => setVals((v: any) => ({ ...v, [p.id]: { ...(v[p.id] ?? {}), [x.name]: +e.target.value } }))} /></label>))}</div>}
      <p className="text-chip text-muted"><strong>Limits:</strong> {p.limits}{p.needs_benchmark ? ' Needs a benchmark.' : ''}</p>
      <div className="mt-auto"><Button variant="primary" onClick={() => use(p.id)}>Edit in builder</Button> <Button onClick={()=>use(p.id,true)}>Backtest</Button></div>
    </article>);
}

type Saved = {
  id:number; name:string; version:number; created_at:string; definition:Strategy;
};
function rules(s:Strategy) {
  const items=[['Entry',s.entry_rules],['Exit',s.exit_rules]];
  if(s.mode==='long_short')items.push(['Short entry',s.short_entry_rules],['Short exit',s.short_exit_rules]);
  return items.map(([label,g])=>{
    try{return {label,text:g?.conditions?.length?describe(g):'No rule'}}
    catch{return {label,text:'This rule cannot be read.'}}
  });
}
function reason(s:Strategy){
  if(!s.instrument)return 'Add a symbol in Edit to enable tracking.';
  if(s.timeframe!=='1d')return 'Tracking requires daily bars.';
  if(!supported(s))return 'Tracking requires simple long-only SMA, EMA, RSI or MACD rules without extra risk limits.';
  return '';
}
function metrics(s:Strategy){
  const m=s.scanSnapshot;
  return m?'Sample CAGR '+ret(m.cagr)+' · Sharpe '+ratio(m.sharpe)+' · Max drawdown '+ret(m.drawdown):'No saved backtest metrics';
}
const pinKey='library.favourites.v1';
const viewKey='library.view.v1';
const initial={query:'',filter:'All',sort:'Newest',selected:[] as number[],compare:false};
function SavedList({saved,open}:{saved:Saved[];open:(id:number,action?:string)=>void}){
  const {toast}=useApp();
  const {rows}=useBook();
  const [sources,setSources]=useState<{runs:Set<string>;scans:Set<string>}|null>(null);
  useEffect(()=>{
    if(!saved.some(x=>x.definition.sourceRun))return;
    Promise.all([api('/api/backtests'),api('/api/universe/runs')]).then(([runs,scans])=>
      setSources({runs:new Set(runs.map((r:{id:string})=>r.id)),scans:new Set(scans.map((r:{id:string})=>r.id))})
    ).catch(()=>toast('Could not check the original runs.','error'));
  },[saved,toast]);
  const [pins,setPins]=useState<number[]>(()=>{
    try{return JSON.parse(workspace.getItem(pinKey)||'[]')}catch{return []}
  });
  const [view,setView]=useState<typeof initial>(()=>{
    try{
      const old=JSON.parse(sessionStorage.getItem(viewKey)||'null');
      if(old?.latest===saved[0]?.id&&old?.view)return old.view;
    }catch{}
    return initial;
  });
  useEffect(()=>{
    try{sessionStorage.setItem(viewKey,JSON.stringify({latest:saved[0]?.id,view}))}catch{}
  },[view,saved]);
  const change=(patch:Partial<typeof initial>)=>setView(prev=>({...prev,...patch}));
  const togglePin=(id:number)=>{
    const next=pins.includes(id)?pins.filter(x=>x!==id):[...pins,id];
    try{workspace.setItem(pinKey,JSON.stringify(next));setPins(next)}
    catch{toast('Unable to save favourites in this browser.','error')}
  };
  const tracked=new Set(rows.map(w=>identity(w.strategy)));
  const entries=saved.map(item=>{
    const s=item.definition;
    const explanation=reason(s);
    const watching=!explanation&&tracked.has(identity(s));
    const pinned=pins.includes(item.id);
    return {...item,explanation,watching,pinned,conditions:rules(s)};
  });
  const selected=entries.filter(item=>view.selected.includes(item.id));
  const runIds=Array.from(new Set(selected.map(x=>x.definition.sourceRun).filter(id=>sources?.runs.has(id))));
  const toggle=(id:number)=>{
    const ids=view.selected.includes(id)?view.selected.filter(x=>x!==id):[...view.selected,id];
    change({selected:ids,compare:view.compare&&ids.length>1});
  };
  const filters:Record<string,(item:typeof entries[number])=>boolean>={
    All:()=>true, Favourites:x=>x.pinned,Tracked:x=>x.watching,
    'Ready to track':x=>!x.watching&&!x.explanation,
    'From scans':x=>!!x.definition.scanSnapshot?.scan
  };
  const matches=entries.filter(item=>{
    const s=item.definition;
    const text=[item.name,s.instrument,'v'+item.version,...item.conditions.map(c=>c.text)].join(' ').toLowerCase();
    return view.query.trim().toLowerCase().split(/\s+/).every(word=>text.includes(word));
  });
  const visible=matches.filter(filters[view.filter]||filters.All).sort((a,b)=>{
    if(view.sort==='Name')return a.name.localeCompare(b.name);
    if(view.sort==='Symbol')return (a.definition.instrument||'').localeCompare(b.definition.instrument||'');
    return Date.parse(b.created_at)-Date.parse(a.created_at);
  });
  if(!saved.length)return <section className="p-5 bg-canvas border border-line grid gap-2">
    <h3 className="font-semibold">Save your first strategy</h3>
    <p>Choose a preset, build your own rules or save a match from the Top 100 scan.</p>
    <Link className="underline text-primary" href="/universe/">Open Top 100 scan</Link>
  </section>;
  return <>
    <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
      <Input type="search" aria-label="Search saved strategies" placeholder="Search name, symbol or rule" value={view.query} onChange={e=>change({query:e.target.value})}/>
      <Select aria-label="Sort saved strategies" value={view.sort} onChange={e=>change({sort:e.target.value})}>
        <option>Newest</option><option>Name</option><option>Symbol</option>
      </Select>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Saved strategy filters">
      {Object.entries(filters).map(([key,test])=><Chip key={key} active={view.filter===key} onClick={()=>change({filter:key})}>{key} · {matches.filter(test).length}</Chip>)}
    </div>
    <div className="flex flex-wrap gap-3 items-center text-base13">
      <span aria-live="polite">{visible.length} of {saved.length} saved · Select up to 3 to compare</span>
      {!!selected.length&&<>
        {selected.map(x=><button key={x.id} className="text-primary" onClick={()=>toggle(x.id)} aria-label={'Remove '+x.name+' v'+x.version}>{x.definition.instrument||x.name} v{x.version} ×</button>)}
        <Button variant="primary" disabled={selected.length<2} onClick={()=>change({compare:!view.compare})}>{view.compare?'Close comparison':'Compare selected'}</Button>
        {selected.length<2&&<span className="text-chip text-muted">Select at least two to compare.</span>}
        <button className="underline" onClick={()=>change({selected:[],compare:false})}>Clear selection</button>
      </>}
    </div>
    {view.compare&&selected.length>=2&&<section className="grid grid-cols-1 gap-3 p-3 bg-canvas border border-line">
      <h3 className="font-semibold">Strategy comparison</h3>
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="data-table w-full text-base13 text-left">
          <thead><tr><th className="p-2">Setting</th>{selected.map(x=><th className="min-w-[155px] p-2" key={x.id}>{x.name} · v{x.version}</th>)}</tr></thead>
          <tbody>{['Symbol','Bar size','Direction','Entry','Exit','Short entry','Short exit','Sizing','Risk limits','Tracking','Sample results'].map(label=>{
            const cells=selected.map(x=>{
              const s=x.definition;
              switch(label){
                case 'Symbol':return s.instrument||'Unassigned';
                case 'Bar size':return s.timeframe;
                case 'Direction':return s.mode==='long_short'?'Long and short':'Long only';
                case 'Sizing':return [s.position_sizing?.value,s.position_sizing?.method?.replaceAll('_',' ')].join(' ');
                case 'Risk limits':return Object.entries(s.risk||{}).filter(([,v])=>v).map(([k,v])=>k.replaceAll('_',' ')+' '+v).join(', ')||'None';
                case 'Tracking':return x.watching?'Tracked':x.explanation||'Ready to track';
                case 'Sample results':return metrics(s);
                default:return x.conditions.find(c=>c.label===label)?.text||'—';
              }
            });
            if(cells.every(c=>c==='—'))return null;
            return <tr key={label} className="align-top border-t border-line">
              <th scope="row" className={'p-2 '+(new Set(cells).size>1?'text-primary':'text-muted')}>{label}</th>
              {cells.map((cell,i)=><td key={i} className="p-2">{cell}</td>)}
            </tr>
          })}</tbody>
        </table>
      </div>
      <p className="text-chip text-muted">Sample results replay synthetic trades. {runIds.length===selected.length?<Link className="underline text-primary" href={'/compare/?ids='+runIds.map(encodeURIComponent).join(',')+'&library=1'}>Compare original runs</Link>:'To compare performance, select strategies with distinct saved runs.'}</p>
    </section>}
    {!visible.length&&<p>No saved strategies match. <button className="underline text-primary" onClick={()=>change({filter:'All',query:''})}>Reset filters</button></p>}
    <ul className="grid grid-cols-1 gap-3">
      {visible.map(item=>{
        const {id,name,version,definition:s,conditions,pinned,explanation}=item;
        const checked=view.selected.includes(id);
        return <li key={id} className={'border rounded-card p-4 grid grid-cols-1 gap-3 '+(checked?'border-primary':'border-line')}>
          <div className="flex items-center gap-3 flex-wrap">
            <input className="w-5 h-5" type="checkbox" aria-label={'Compare '+name+' v'+version} checked={checked} disabled={!checked&&selected.length>=3} onChange={()=>toggle(id)}/>
            <h3 className="font-semibold break-words">{name} · v{version}</h3>
            <strong className="text-primary">{s.instrument||'No symbol'}</strong>
            <span className="text-chip text-muted">{s.timeframe==='1d'?'Daily':s.timeframe} · {dateOnly(item.created_at)}</span>
            <button className="ml-auto text-primary text-base13" aria-pressed={pinned} onClick={()=>togglePin(id)}>{pinned?'★ Favourite':'☆ Favourite'}</button>
          </div>
          <dl className="grid gap-3 md:grid-cols-2 text-base13">
            {conditions.map(({label,text})=><div className={'border-l-2 pl-3 '+(label.toLowerCase().includes('exit')?'border-loss':'border-gain')} key={label}>
              <dt className="text-chip text-muted">{label}</dt><dd>{text}</dd>
            </div>)}
          </dl>
          {s.scanSnapshot&&<p className="text-base13">{metrics(s)}</p>}
          <div className="flex flex-wrap gap-2 items-center text-base13">
            <Button onClick={()=>open(id)}>Edit</Button>
            <Button onClick={()=>open(id,'copy')}>Duplicate</Button>
            <Button onClick={()=>open(id,'run')}>Backtest</Button>
            {!explanation&&<LibraryTrack strategy={s} id={String(id)}/>}
            {s.sourceRun&&sources&&!sources.runs.has(s.sourceRun)&&<span className="text-muted">Original run unavailable</span>}
            {sources?.runs.has(s.sourceRun)&&<Link className="text-primary underline" href={'/results/?id='+encodeURIComponent(s.sourceRun)+'&library=1'}>Original result</Link>}
            {sources?.scans.has(s.scanSnapshot?.scan)&&<Link className="text-primary underline" href={'/universe/?run='+encodeURIComponent(s.scanSnapshot.scan)}>Open scan</Link>}
          </div>
          {explanation&&<p className="text-chip text-muted">{explanation}</p>}
        </li>
      })}
    </ul>
  </>;
}

export default function Library() {
  const { presets, loadPreset, setStrategy, setAsset, toast, ready } = useApp(); const router = useRouter();
  const [fam, setFam] = useState('All'); const [vals, setVals] = useState<Record<string, Record<string, number>>>({});
  const [saved,setSaved]=useState<Saved[]|null>(null);
  const [error,setError]=useState(false);
  const [browse,setBrowse]=useState(false);
  useEffect(()=>{api('/api/strategies').then(setSaved).catch(()=>setError(true))},[]);
  const [section, setSection] = useState('All');
  const [query,setQuery]=useState('');
  const match=(text:string)=>text.toLowerCase().includes(query.trim().toLowerCase());
  const use = async (id: string,run=false) => { try { await loadPreset(id, vals[id]); router.push(run?'/new/#capital':'/builder/'); } catch (e: any) { toast(e.message, 'error'); } };
  const useSaved = async (sid: number, action='edit') => { try { const r = await api(`/api/strategies/${sid}`); setAsset(null);setStrategy(action==='copy'?{...r.definition,name:r.name+' copy',preset:null}:r.definition); router.push(action==='run'?(r.definition.instrument?'/new/#review':'/new/#asset'):'/builder/'); } catch (e: any) { toast(e.message, 'error'); } };
  if(error)return <Banner kind="error">Unable to load saved strategies. Refresh to retry.</Banner>;
  if (!ready||!saved) return <Loading label="Loading strategies…" className="" />;
  return (
    <Card><div className="p-4 lg:p-6 grid grid-cols-1 gap-4 [overflow-wrap:anywhere]">
      <h2 className="sr-only">Strategies</h2>
      <div className="flex flex-wrap gap-3 items-center">
        <Button variant={!browse?'primary':'secondary'} aria-pressed={!browse} onClick={()=>setBrowse(false)}>Saved strategies ({saved.length})</Button>
        <Button variant={browse?'primary':'secondary'} aria-pressed={browse} onClick={()=>setBrowse(true)}>Presets ({presets.length})</Button>
        <Link className="text-primary underline sm:ml-auto" href="/builder/">Open strategy builder</Link>
      </div>
      {!browse?<><p className="text-base13 text-muted">Saved in this browser. Track a strategy to follow its daily signals on the dashboard. Tracking records no purchase.</p>
      <SavedList saved={saved} open={useSaved}/></>:<>
      <Input type="search" aria-label="Search presets" placeholder="Search presets by name or indicator" value={query} onChange={e=>{setQuery(e.target.value);setSection('All');setFam('All')}} />
      {!presets.some(p=>match(p.name+' '+p.family+' '+p.desc))&&<p>No presets found. <button className="underline text-primary" onClick={()=>setQuery('')}>Clear search</button></p>}
      <Banner kind="info">Presets are textbook starting points, not recommendations. Whether any of them works on a given asset and period is exactly what a backtest is for, and a good past result does not predict a good future one.</Banner>
      <div className="flex gap-[7px] flex-wrap items-center" role="group" aria-label="Show section">
        <span className="text-chip text-muted">Show</span>
        {['All', ...SECTIONS].map(sec => <Chip key={sec} active={section === sec} onClick={() => { setSection(sec); setFam('All'); }}>{sec}{sec !== 'All' ? ` (${presets.filter(p => match(p.name+' '+p.family+' '+p.desc) && (p.section ?? 'Indicator strategies') === sec).length})` : ''}</Chip>)}
      </div>
      {SECTIONS.filter(sec => section === 'All' || section === sec).map(sec => {
        const inSec = presets.filter(p => match(p.name+' '+p.family+' '+p.desc) && (p.section ?? 'Indicator strategies') === sec);
        if(!inSec.length)return null;
        const fams = Array.from(new Set(inSec.map(p => p.family)));
        return (
          <section key={sec} className="grid grid-cols-1 gap-3" aria-label={sec}>
            <Section title={sec} />
            <p className="text-base13 text-body">{BLURB[sec]}</p>
            <div className="flex gap-[7px] flex-wrap" role="group" aria-label={`Filter ${sec} by family`}>
              {['All', ...fams].map(f => <Chip key={f} active={fam === f || (f === 'All' && !fams.includes(fam))} onClick={() => {setSection(sec);setFam(f)}}>{f}</Chip>)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {inSec.filter(p => !fams.includes(fam) || p.family === fam).map(p => <PresetCard key={p.id} p={p} vals={vals} setVals={setVals} use={use} />)}
            </div>
          </section>);
      })}

      </>}
    </div></Card>
  );
}
