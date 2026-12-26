'use client';
import {luckNote,survivorNote} from '@/lib/evidence';
// Top 100 run: for each of the Top 100 Nifty 500 companies, backtest only the strategies whose buy rules are true today.
import {TrackButton} from '@/components/Tracker';
import {barDate,latestBar} from '@/lib/signals';
import {Modes} from '@/components/Modes';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Banner, Button, Field, Input, Select, StatusBadge, Loading, Help } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';

interface Company { rank: number; symbol: string; name: string; sector: string | null; market_cap: number | null }
interface Top100 { as_of: string | null; source: string; count: number; companies: Company[]; warning: string | null; stale?: boolean; age_days?: number; refresh?: { state: string; message: string; done: number; total: number } }
interface RunStrategy { name: string; status: string; error: string | null; id: string | null; activation: string }
interface RunCompany { rank: number; symbol: string; name: string; status: string; error: string | null; scan: { checked: number; active: number; bar_date: string } | null; strategies: RunStrategy[] }
interface Counts { companies_total: number; companies_done: number; companies_ok: number; companies_no_active: number; companies_failed: number; active_found: number; backtests_ok: number; backtests_failed: number; backtests_skipped: number }
interface Run { signalDay?:number; id: string; status: string; message: string; created_at: string; elapsed_s: number; counts: Counts; companies: RunCompany[]; log: string[]; notes: string[]; universe: { source: string; as_of: string; warning: string | null } | null;
  current: { company: string | null; strategy: string | null; active: number; done: number }; config: { data: { start: string; end: string }; evaluation: { mode: string } } }
interface Row { company: string; symbol: string; strategy: string; section: string; status: string; activation: string; error: string | null; backtest_id: string | null; start: string | null; end: string | null; total_return_pct: number | null; cagr_pct: number | null;
  win_rate_pct: number | null; n_trades: number | null; max_drawdown_pct: number | null; sharpe: number | null; profit_factor: number | null; avg_winner_inr: number | null; avg_loser_inr: number | null; [k: string]: any }
interface CmpRow { strategy: string; section: string; companies: number; median_cagr_pct: number | null; median_sharpe: number | null; median_profit_factor: number | null; median_max_drawdown_pct: number | null; median_win_rate_pct: number | null; pct_companies_profitable: number }
interface Summary { counts: Counts; min_trades: number; ranked_rows: number; best_strategy: CmpRow | null; strategy_comparison: CmpRow[]; rank_cagr: Row[]; rank_sharpe: Row[]; rank_profit_factor: Row[]; rank_max_drawdown: Row[];
  no_active: { company: string; symbol: string; rank: number }[]; failed_companies: { company: string; symbol: string; error: string }[] }

const f = (x: number | null | undefined, d = 2) => (x == null ? 'n/a' : x.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
const dur = (s: number) => `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
const STATUS: Record<string, string> = { queued: 'Waiting', scanning: 'Checking signals', running: 'Backtesting', done: 'Done', no_active: 'No Active Strategies', failed: 'Failed', cancelled: 'Cancelled', skipped: 'Skipped' };
const tone = (s: string) => (s === 'done' ? 'text-gain' : s === 'failed' ? 'text-loss' : s === 'no_active' ? 'text-muted' : 'text-body');

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-card border border-line bg-surface p-4 lg:p-5 grid gap-3 grid-cols-[minmax(0,1fr)] min-w-0"><h3 className="text-[18px] font-semibold">{title}</h3>{children}</section>;
}

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return <div className="border border-line p-3 min-w-0"><div className="text-chip text-muted">{label}</div><div className="text-[20px] font-semibold num break-words">{value}</div>{sub && <div className="text-chip text-muted">{sub}</div>}</div>;
}

function Rank({ scan,title, rows, k, d = 2, suffix = '' }: { scan:string; title: string; rows: Row[]; k: string; d?: number; suffix?: string }) {
  return (
    <div className="min-w-0"><h4 className="font-semibold mb-1">{title}</h4>
      <ol className="grid gap-1 text-chip">{rows.length === 0 && <li className="text-muted">Nothing qualifies yet.</li>}
        {rows.map((r, i) => <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><span className="min-w-0"><Link className="text-primary underline block truncate" href={`/results/?id=${r.backtest_id}&scan=${scan}`}>{r.company}</Link><span className="text-muted block truncate" title={r.strategy}>{r.strategy}</span></span><strong className="num">{f(r[k], d)}{suffix}</strong></li>)}</ol></div>
  );
}

const metrics = {
  cagr_pct:'CAGR %', sharpe:'Sharpe', max_drawdown_pct:'Max drawdown %',
  profit_factor:'Profit factor', win_rate_pct:'Win rate %', n_trades:'Trades'
};
type Metric = keyof typeof metrics;
const primaryMetrics:Metric[]=['cagr_pct','sharpe','max_drawdown_pct','n_trades'];
const keys = Object.keys(metrics) as Metric[];
const defaults = {
  company:'', strategy:'', sort:'cagr_pct' as Metric,
  cagr_pct:'', sharpe:'', max_drawdown_pct:'', profit_factor:'', win_rate_pct:'', n_trades:''
};
function score(row:Row,key:Metric){
  const value=row[key];
  if(value==null)return -Infinity;
  return key==='max_drawdown_pct' ? -Math.abs(value) : value;
}

function validTradeMinimum(value:string) {
  return value==='' || (/^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value)));
}

function Results({run}:{run:Run}){
  const storage='scan.view.'+run.id;
  const initial={filters:defaults, selected:[] as string[]};
  const [view,setView]=useState<typeof initial>(()=>{
    try{
      const saved=JSON.parse(sessionStorage.getItem(storage)||'null')??initial;
      if(!validTradeMinimum(saved.filters.n_trades)) saved.filters.n_trades='';
      return saved;
    }
    catch{return initial}
  });
  useEffect(()=>{try{sessionStorage.setItem(storage,JSON.stringify(view))}catch{}},[storage,view]);
  const {filters:q,selected}=view;
  const setF=(key:keyof typeof defaults)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>{
    const value=e.target.value;
    if(key==='n_trades'&&!validTradeMinimum(value))return;
    setView({...view,filters:{...q,[key]:value}});
  };
  const [data,setData]=useState<{rows:Row[],summary:Summary}|null>(null);
  const [error,setError]=useState(false);
  const [minTrades,setMinTrades]=useState(5);
  const live=run.counts.backtests_ok;
  useEffect(()=>{
    let current=true;
    api('/api/universe/runs/'+run.id+'/results?min_trades='+minTrades)
      .then(d=>{if(current){setData(d);setError(false)}})
      .catch(()=>{if(current)setError(true)});
    return ()=>{current=false};
  },[run.id,run.status,live,minTrades]);
  if(error)return <Banner kind="error">Unable to load matches. Refresh to retry.</Banner>;
  if(!data)return <Loading label="Loading matches…" className="" />;
  const s=data.summary;
  const all=data.rows.filter(r=>r.backtest_id&&r.status==='done');
  const ids=selected.filter(id=>all.some(r=>r.backtest_id===id));
  function toggle(id:string){
    setView({...view,selected:ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]});
  }
  const activeMetrics=keys.filter(k=>k==='n_trades'?Number(q[k])>0:q[k]!=='');
  const rows=all.filter(r=>
    (r.company+' '+r.symbol).toLowerCase().includes(q.company.trim().toLowerCase()) &&
    (!q.strategy||q.strategy===r.strategy) &&
    activeMetrics.every(k=>score(r,k)>=(k==='max_drawdown_pct'?-Math.abs(+q[k]):+q[k]))
  ).sort((a,b)=>score(b,q.sort)-score(a,q.sort)||a.symbol.localeCompare(b.symbol));
  const applied=[q.company.trim()&&'search “'+q.company.trim()+'”',q.strategy&&'strategy '+q.strategy,...activeMetrics.map(k=>metrics[k]+(k==='max_drawdown_pct'?' limit ':' at least ')+q[k])].filter(Boolean).join('; ');
  const exportUrl='/api/universe/runs/'+run.id+'/export?ids='+rows.map(r=>r.backtest_id).join(',')+'&'+new URLSearchParams({sorted:q.sort==='max_drawdown_pct'?'Smallest drawdown':'Highest '+metrics[q.sort],filtered:applied||'None'})+'&format=';
  const day=run.signalDay;
  return <Section title={day!=null?'Simulated entry matches · '+barDate(day):'Archived sample results'}>
    {day!=null&&day<latestBar()&&<Banner kind="warn">These matches were evaluated at the {barDate(day)} close, {latestBar()-day===1?'1 session':latestBar()-day+' sessions'} ago. They may no longer apply. Run a new scan, or track a match to evaluate it at the latest close.</Banner>}
    <p className="text-base13">{day!=null?'Open Details & actions to track a match on the dashboard or save it to the library.':'Run a new scan to enable tracking.'} <Link className="text-primary underline" href="/">Tracked strategies</Link></p>
    <p className="rounded-btn border-l-2 border-primary bg-canvas px-3 py-2 text-base13"><strong>Sample backtests</strong> replay historical examples. Different companies can show identical results. These figures do not measure the outcome of a signal.</p>
    <details className="text-base13"><summary className="cursor-pointer text-warn min-h-11 flex items-center">Before relying on these matches</summary>
      <p className="mb-2">{luckNote}</p><p>{survivorNote()}</p>
    </details>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Field label="Company or symbol"><Input placeholder="Search matches" value={q.company} onChange={setF('company')}/></Field>
      <Field label="Strategy"><Select value={q.strategy} onChange={setF('strategy')}><option value="">All strategies</option>
        {Array.from(new Set(all.map(r=>r.strategy))).sort().map(name=><option key={name}>{name}</option>)}
      </Select></Field>
      <Field label="Sort by"><Select value={q.sort} onChange={setF('sort')}>{keys.map(k=><option key={k} value={k}>{k==='max_drawdown_pct'?'Smallest drawdown':'Highest '+metrics[k]}</option>)}</Select></Field>
    </div>
    <details open={activeMetrics.length>0||undefined}>
      <summary className="cursor-pointer font-semibold">Performance filters · {activeMetrics.length} active</summary>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 mt-2">
        {keys.map(k=><Field key={k} label={k==='n_trades'?'Minimum trades':k==='max_drawdown_pct'?'Drawdown limit %':'Min '+metrics[k]}
          helper={k==='n_trades'?'Show strategies with at least this many completed trades.':undefined}>
          {k==='n_trades'
            ? <Input aria-label="Minimum trades" inputMode="numeric" pattern="[0-9]*" placeholder="Any" value={q[k]} onChange={setF(k)}/>
            : <Input type="number" step="any" placeholder="Any" value={q[k]} onChange={setF(k)}/>}
        </Field>)}
      </div>
    </details>
    <div className="flex flex-wrap gap-3 items-center text-base13">
      <strong aria-live="polite">{rows.length} of {all.length} matches · {new Set(rows.map(r=>r.symbol)).size} companies</strong>
      <button className="text-primary underline" onClick={()=>setView({...view,filters:defaults})}>Reset filters</button>
      {!!rows.length&&<><a className="text-primary underline" href={exportUrl+'csv'}>Export CSV</a><a className="text-primary underline" href={exportUrl+'xlsx'}>Export Excel</a></>}
    </div>
    <div className="bg-canvas border border-line rounded-pill p-3 flex flex-wrap gap-3 items-center text-base13">
      <span>{ids.length} of 6 selected</span>
      {ids.map(id=>{const r=all.find(x=>x.backtest_id===id)!;return <button key={id} title={r.strategy} aria-label={'Remove '+r.symbol+' '+r.strategy} onClick={()=>toggle(id)}>{r.symbol} ×</button>})}
      {ids.length>=2?<Link className="text-primary font-semibold underline" href={'/compare/?ids='+ids.join(',')+'&scan='+run.id}>Compare selected</Link>:<span>Select at least two matches to compare</span>}
      {!!ids.length&&<button onClick={()=>setView({...view,selected:[]})}>Clear selection</button>}
    </div>
    {!rows.length&&<p>{all.length?'No matches meet these filters. Try lowering a minimum or resetting the filters.':'No completed matches for this scan.'}</p>}
    {rows.map(r=>{
      const id=r.backtest_id!;
      const signalDate=r.signalDay!=null?barDate(r.signalDay):null;
      const period=r.start && r.end ? String(r.start).slice(0,10)+' – '+String(r.end).slice(0,10) : null;
      const lowSample=r.n_trades!=null&&r.n_trades<5;
      return <article key={id} className="border-t border-line py-2 text-base13">
        <div className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center">
          <div className="flex gap-2 items-center">
            <input type="checkbox" className="w-5 h-5 shrink-0" aria-label={'Compare '+r.symbol+' '+r.strategy} checked={ids.includes(id)} disabled={ids.length>=6&&!ids.includes(id)} onChange={()=>toggle(id)}/>
            <div className="min-w-0 break-words">
              <div className="text-chip font-semibold text-primary">
                {signalDate?<>Simulated entry · <time dateTime={signalDate}>{signalDate}</time></>:'Archived · No signal date'}
              </div>
              <strong>{r.symbol}</strong> <span className="text-muted">· {r.company}</span><br/>
              <Link className="text-primary underline" href={'/results/?id='+id+'&scan='+run.id}>{r.strategy}</Link>
            </div>
          </div>
          <div className="rounded-btn bg-canvas px-2 py-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-chip text-muted">
              <strong>Sample backtest</strong>
              {period&&<span className="tabular-nums">{period}</span>}
            </div>
            <dl className="grid grid-cols-[1fr_1fr_1.8fr_auto] lg:grid-cols-4 gap-1 sm:gap-2 text-right tabular-nums">
              {primaryMetrics.map(k=><div key={k}>
                <dt className="text-muted text-chip">{metrics[k]}</dt>
                <dd className={'num '+(k===q.sort?'font-semibold text-primary':'')}>{f(r[k],k==='n_trades'?0:2)}</dd>
              </div>)}
            </dl>
          </div>
        </div>
        <div className="relative">
          <details>
            <summary aria-label={'Details for '+r.symbol+' '+r.strategy} className={'cursor-pointer py-2 text-primary font-semibold '+(lowSample?'pr-32':'')}>
              {r.signalDay!=null?'Details & actions':'More metrics'}
              {!primaryMetrics.includes(q.sort)&&<span className="ml-2 inline-block num">{metrics[q.sort]} {f(r[q.sort])}</span>}
            </summary>
            <div className="grid gap-2 bg-canvas rounded-btn p-3">
              {r.activation&&<p className="border-b border-line pb-2"><strong>{signalDate?'Entry rule met on '+signalDate:'Archived rule'}</strong><br/>{r.activation}</p>}
              <strong>Additional sample backtest metrics</strong>
              <dl className="grid grid-cols-2 md:grid-cols-5 gap-2">
                {keys.filter(k=>!primaryMetrics.includes(k)).map(k=><div key={k}><dt className="text-muted">{metrics[k]}</dt><dd className="num">{f(r[k])}</dd></div>)}
                <div><dt className="text-muted">Return %</dt><dd className="num">{f(r.total_return_pct)}</dd></div>
                <div><dt className="text-muted">Average win ₹</dt><dd className="num">{f(r.avg_winner_inr)}</dd></div>
                <div><dt className="text-muted">Average loss ₹</dt><dd className="num">{f(r.avg_loser_inr)}</dd></div>
              </dl>
              {r.signalDay!=null&&<TrackButton id={id} scan={run.id}/>}
            </div>
          </details>
          {lowSample&&<span className="absolute top-0 right-0 inline-flex items-center py-2 pr-2">
            <StatusBadge tone="warn">Low sample</StatusBadge><Help label="About low sample" text="Fewer than 5 completed trades. Historical performance may be unreliable due to the limited sample size."/>
          </span>}
        </div>
      </article>
    })}
    <details><summary className="cursor-pointer font-semibold">Full scan rankings and strategy comparison · ignores match filters</summary>
      <div className="grid grid-cols-1 gap-3 mt-3">
        <Field label="Minimum trades for rankings" helper="Results with very few trades are noise, so they are left out of the rankings and the comparison below (the full table still shows them).">
          <Input type="number" min={0} value={minTrades} onChange={e => setMinTrades(Math.max(0, +e.target.value))} className="max-w-[120px]" /></Field>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Rank scan={run.id} title="Top 10 by CAGR" rows={s.rank_cagr} k="cagr_pct" suffix="%" /><Rank scan={run.id} title="Top 10 by Sharpe" rows={s.rank_sharpe} k="sharpe" />
          <Rank scan={run.id} title="Top 10 by profit factor" rows={s.rank_profit_factor} k="profit_factor" /><Rank scan={run.id} title="Lowest max drawdown" rows={s.rank_max_drawdown} k="max_drawdown_pct" suffix="%" />
        </div>
        <h4 className="font-semibold">Overall strategy performance comparison</h4>
        <DataTable<CmpRow & Record<string, any>> caption="Strategy comparison across companies" rows={s.strategy_comparison as any} rowKey={r => r.strategy} pageSizes={[10, 25, 50]} initialSort={{ key: 'median_cagr_pct', desc: true }}
          cols={[{ key: 'strategy', label: 'Strategy' }, { key: 'section', label: 'Type' }, { key: 'companies', label: 'Companies', align: 'right' },
            { key: 'median_cagr_pct', label: 'Median CAGR %', align: 'right', render: r => f(r.median_cagr_pct) }, { key: 'median_sharpe', label: 'Median Sharpe', align: 'right', render: r => f(r.median_sharpe) },
            { key: 'median_profit_factor', label: 'Median PF', align: 'right', render: r => f(r.median_profit_factor) }, { key: 'median_max_drawdown_pct', label: 'Median max DD %', align: 'right', render: r => f(r.median_max_drawdown_pct) },
            { key: 'median_win_rate_pct', label: 'Median win %', align: 'right', render: r => f(r.median_win_rate_pct, 1) }, { key: 'pct_companies_profitable', label: '% profitable', align: 'right', render: r => f(r.pct_companies_profitable, 0) }]} />
      </div></details>
        {s.no_active.length > 0 && <details><summary className="cursor-pointer font-semibold">{s.no_active.length} companies with No Active Strategies</summary><p className="text-chip text-muted mt-1">{s.no_active.map(x => x.company).join(', ')}</p></details>}
        {s.failed_companies.length > 0 && <details open><summary className="cursor-pointer font-semibold text-loss">{s.failed_companies.length} companies failed</summary><ul className="text-chip mt-1 grid gap-0.5">{s.failed_companies.map(x => <li key={x.symbol}><strong>{x.company}</strong>: {x.error}</li>)}</ul></details>}
    </Section>
  ;
}

function inProgress(status:string) {
  return ['queued','scanning','running'].includes(status);
}

function phaseLabel(status:string) {
  if(status==='running')return 'Preparing sample results';
  if(status==='done')return 'Scan complete';
  return STATUS[status]??status;
}

function ScanTotals({counts:c}:{counts:Counts}) {
  return <p className="text-base13 num text-muted">
    {c.companies_done} of {c.companies_total} companies checked · {c.backtests_ok} successful backtests · <strong className="text-text">{c.active_found===0?'No matching strategies':c.active_found===1?'1 matching strategy':c.active_found+' matching strategies'}</strong>
    {!!c.companies_failed&&<span className="text-loss"> · {c.companies_failed} companies failed</span>}
    {!!c.backtests_failed&&<span className="text-loss"> · {c.backtests_failed} backtests failed</span>}
  </p>;
}

function Dashboard({ id }: { id: string }) {
  const [run, setRun] = useState<Run | null>(null); const [err, setErr] = useState<string | null>(null); const { toast } = useApp();
  const load = useCallback(() => api<Run>(`/api/universe/runs/${id}`).then(setRun).catch(e => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  const active = !!run&&inProgress(run.status);
  useEffect(() => { if (!active) return; const t = setInterval(load, 500); return () => clearInterval(t); }, [active, load]);
  const act = async (path: string, ok: string) => { try { await api(path, { method: 'POST' }); toast(ok); load(); } catch (e: any) { toast(e.message, 'error'); } };
  if (err) return <Banner kind="error" title="Could not load the run">{err}</Banner>;
  if (!run) return <Loading label="Loading…" className="text-muted" />;
  const c = run.counts;
  const complete=run.status==='done';
  const issues=c.companies_failed>0||c.backtests_failed>0;
  const title=complete&&issues?'Completed with errors':phaseLabel(run.status);
  return (
    <div className="grid gap-3 min-w-0">
      <section className="rounded-card border border-line bg-surface p-4 lg:p-5 grid gap-2">
        <div role="status" aria-atomic="true" className="grid gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            {active&&<span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent motion-safe:animate-spin"/>}
            <h2 className="text-section font-semibold">{title}</h2>
            <span className="text-muted text-chip">{new Date(run.created_at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</span>
          </div>
          {active?<p className="text-muted">This preview covers {c.companies_total} companies. Results will appear here automatically.</p>
            :complete?<ScanTotals counts={c}/>
            :<p>{run.status==='cancelled'?'Resume this scan to view the sample results.':'Check the scan details or try again.'}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-base13">
          {active&&<Button onClick={()=>act('/api/universe/runs/'+id+'/cancel','Scan cancelled.')}>Cancel</Button>}
          {!active&&!complete&&<Button variant="primary" onClick={()=>act('/api/universe/runs/'+id+'/resume','Scan resumed.')}>Resume</Button>}
          {!active&&issues&&<Button onClick={()=>act('/api/universe/runs/'+id+'/resume?retry_failed=true','Retry requested.')}>Retry failed items</Button>}
          {complete&&c.active_found>0&&<a className="text-primary underline" href="#matches">Jump to matches</a>}
          <Link className="text-primary underline" href="/">Tracked strategies</Link>
        </div>
      </section>
      {!active&&run.status!=='cancelled'&&<details open={!complete||issues}>
      <summary className="cursor-pointer font-semibold py-2">Scan details</summary>
      <Section title="Scan breakdown">
        <div className="grid gap-3 grid-cols-[minmax(0,1fr)]">
          <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
            <Tile label="Total companies" value={c.companies_total} /><Tile label="Completed" value={c.companies_done} /><Tile label="Remaining" value={c.companies_total - c.companies_done} /><Tile label="Elapsed" value={dur(run.elapsed_s)} />
            <Tile label="Matching strategies" value={c.active_found} />
            <Tile label="Backtested successfully" value={c.backtests_ok} /><Tile label="Failed backtests" value={c.backtests_failed} /><Tile label="No active strategies" value={c.companies_no_active} /><Tile label="Companies failed" value={c.companies_failed} />
          </div>
          {run.universe?.warning && <Banner kind="warn" title="Universe note">{run.universe.warning}</Banner>}
          {run.notes.length > 0 && <Banner kind="info" title="Notes">{run.notes.slice(0, 3).join(' ')}{run.notes.length > 3 ? ` (+${run.notes.length - 3} more)` : ''}</Banner>}
          <details open={active}><summary className="cursor-pointer font-semibold">Scan log</summary>
            <pre className="text-[12px] bg-canvas border border-line p-2 max-h-60 overflow-auto whitespace-pre-wrap">{run.log.slice(-40).join('\n')}</pre></details>
          <details><summary className="cursor-pointer font-semibold">Companies ({c.companies_total})</summary>
            <DataTable<RunCompany & Record<string, any>> caption="Company progress" rows={run.companies as any} rowKey={r => r.symbol} pageSizes={[25, 50, 100]} initialSort={{ key: 'rank' }}
              cols={[{ key: 'rank', label: '#', align: 'right' }, { key: 'name', label: 'Company', render: r => <span title={r.symbol}>{r.name}</span> },
                { key: 'status', label: 'Status', render: r => <StatusBadge tone={r.status === 'done' ? 'good' : r.status === 'failed' ? 'bad' : 'muted'} title={r.error ?? ''}>{STATUS[r.status] ?? r.status}{r.error ? `: ${r.error.slice(0, 60)}` : ''}</StatusBadge> },
                { key: 'checked', label: 'Checked', align: 'right', render: r => r.scan?.checked ?? '' }, { key: 'active', label: 'Active', align: 'right', render: r => r.scan?.active ?? '' },
                { key: 'done', label: 'Backtested', align: 'right', render: r => r.strategies.filter((s: RunStrategy) => s.status === 'done').length }, { key: 'failed', label: 'Failed', align: 'right', render: r => r.strategies.filter((s: RunStrategy) => s.status === 'failed').length }]} /></details>
        </div>
      </Section>
      </details>}
      {complete&&<div id="matches" className="min-w-0 scroll-mt-4"><Results key={run.id} run={run} /></div>}
    </div>
  );
}

type ScanSummary = { id: string; created_at: string; status: string; n_companies: number; counts: Counts | null };

// Runs arrive newest first.
function LatestScan({ runs }: { runs: ScanSummary[] }) {
  const last = runs.find(r => r.status === 'done');
  const pending = (last ? runs.slice(0, runs.indexOf(last)) : runs).find(r => inProgress(r.status));
  const when = (r: ScanSummary) => new Date(r.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const c = last?.counts;
  const matches = c?.active_found;
  return <section aria-label="Latest scan" className="rounded-card border border-line bg-surface p-4 lg:p-5 grid gap-2 text-base13">
    <h2 className="text-section font-semibold">Latest scan</h2>
    {pending && <p role="status" className="text-warn">{last?'Newer scan · ':''}{phaseLabel(pending.status)} · <Link className="underline" href={`/universe/?run=${pending.id}`}>View progress</Link></p>}
    {last ? <div className="flex flex-wrap items-center gap-3 justify-between">
      <div className="grid gap-1">
        <p className="flex flex-wrap items-center gap-2"><StatusBadge tone="good">Completed</StatusBadge><span>{when(last)}</span></p>
        {c && <ScanTotals counts={c}/>}
      </div>
      <Link href={`/universe/?run=${last.id}`} className="max-sm:w-full"><Button variant="primary" className="w-full">{matches === 0 ? 'Inspect scan' : 'View matches'}</Button></Link>
    </div> : <p className="text-muted">{pending ? 'No completed scan yet. Matches appear here when it finishes.' : 'No scans yet. Check the settings below, then start your first Top 100 scan.'}</p>}
  </section>;
}

function Setup() {
  const { strategy, data, evaluation, toast } = useApp(); const router = useRouter();
  const [top, setTop] = useState<Top100 | null>(null); const [runs, setRuns] = useState<ScanSummary[]>([]); const [runsLoaded, setRunsLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f1, setF1] = useState({ start: data.start, capital: strategy.initial_capital ?? 100000, commission: +((strategy.costs?.commission_rate ?? 0.001) * 100).toFixed(4), slippage: +((strategy.costs?.slippage_rate ?? 0.0005) * 100).toFixed(4),
    benchmark: strategy.benchmark ?? '^NSEI', timeframe: ['1d', '1wk', '1mo'].includes(strategy.timeframe ?? '1d') ? (strategy.timeframe ?? '1d') : '1d', split: evaluation.mode === 'split', presets: true, saved: true, today: false, maxActive: 0, maxCompanies: 100 });

  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    try{const stored=sessionStorage.getItem('bs.scanForm');if(stored)setF1(JSON.parse(stored))}catch{}
    setLoaded(true);
  },[]);
  useEffect(()=>{if(loaded)sessionStorage.setItem('bs.scanForm',JSON.stringify(f1))},[loaded,f1]);
  const problem=!Number.isInteger(f1.maxCompanies)||f1.maxCompanies<1||f1.maxCompanies>100?'Select 1 to 100 companies.':
    !f1.start||f1.start>=new Date().toISOString().slice(0,10)?'Choose a start date before today.':
    f1.capital<=0?'Enter positive starting capital.':f1.commission<0||f1.slippage<0||f1.maxActive<0||!Number.isInteger(f1.maxActive)?'Review advanced settings.':
    !f1.presets&&!f1.saved?'Choose at least one strategy source.':'';
  const loadTop = useCallback(() => api<Top100>('/api/universe/top100').then(setTop).catch(() => setTop(null)), []);
  const loadRuns = useCallback(() => api<ScanSummary[]>('/api/universe/runs').then(r => { setRuns(r); setRunsLoaded(true); }).catch(() => {}), []);
  useEffect(() => { loadTop(); loadRuns(); }, [loadTop, loadRuns]);
  const scanning = runs.some(r => inProgress(r.status));
  useEffect(() => { if (!scanning) return; const t = setInterval(loadRuns, 1000); return () => clearInterval(t); }, [scanning, loadRuns]);
  const refreshing = top?.refresh?.state === 'running';
  useEffect(() => { if (!refreshing) return; const t = setInterval(loadTop, 2500); return () => clearInterval(t); }, [refreshing, loadTop]);
  const start = async () => {
    setBusy(true);
    try {
      const r = await api<{ id: string }>('/api/universe/runs', { method: 'POST', body: {
        base: { timeframe: "1d", initial_capital: f1.capital, benchmark: f1.benchmark || null, costs: { commission_rate: f1.commission / 100, slippage_rate: f1.slippage / 100 }, position_sizing: strategy.position_sizing, leverage: strategy.leverage ?? 1 },
        data: { start: f1.start, provider: 'yfinance', adjusted: data.adjusted }, evaluation: f1.split ? { mode: 'split', train: 0.6, val: 0.2 } : { mode: 'single' },
        pool: { presets: f1.presets, saved: f1.saved }, include_today: f1.today, max_active_per_company: f1.maxActive, max_companies: f1.maxCompanies } });
      router.push(`/universe/?run=${r.id}`);
    } catch (e: any) { toast(e.message, 'error'); }
    setBusy(false);
  };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF1(x => ({ ...x, [k]: e.target.type === 'number' ? +e.target.value : e.target.value }));
  const tick = (k: 'split' | 'presets' | 'saved' | 'today') => (e: React.ChangeEvent<HTMLInputElement>) => setF1(x => ({ ...x, [k]: e.target.checked }));
  return (
    <div className="grid gap-4 lg:gap-5 grid-cols-[minmax(0,1fr)]">
      {runsLoaded && <LatestScan runs={runs} />}
      <div className="rounded-card border border-line bg-surface p-4 lg:p-5"><Modes mode="scan" disabled={busy}/></div>
      <Banner kind="info" title="Daily signal preview">Only companies matching an entry rule on the latest simulated weekday appear in the results. Track a match to follow it on your dashboard. Saving only adds it to the strategy library. Returns and risk metrics are sample backtests. No live prices or trades.</Banner>
      <Section title="Company universe">
        <p className="text-base13 mb-3">{survivorNote(top?.as_of??undefined)}</p>
        {top && <div className="grid gap-2">
          <p className="text-chip">{top.count} companies · source: <strong>{top.source}</strong> · as of {top.as_of ?? 'unknown'}{top.age_days != null ? ` (${top.age_days} days old${top.stale ? ', stale' : ''})` : ''}</p>
          {top.warning && <Banner kind="warn" title="Using a fallback list">{top.warning}</Banner>}
          <div className="flex gap-3 items-center flex-wrap"><Button onClick={async () => { try { await api('/api/universe/refresh', { method: 'POST' }); loadTop(); } catch (e: any) { toast(e.message, 'error'); } }} disabled={refreshing}>{refreshing ? `Refreshing… ${top.refresh?.done}/${top.refresh?.total}` : 'Refresh from NSE and Yahoo'}</Button>
            {top.refresh && top.refresh.state !== 'idle' && <span className="text-chip text-muted">{top.refresh.message}</span>}</div>
          <details><summary className="cursor-pointer font-semibold">See the {top.count} companies</summary>
            <DataTable<Company & Record<string, any>> caption="Top 100 companies" rows={top.companies as any} rowKey={r => r.symbol} pageSizes={[25, 50, 100]} dense
              cols={[{ key: 'rank', label: '#', align: 'right' }, { key: 'name', label: 'Company' }, { key: 'symbol', label: 'Symbol' }, { key: 'sector', label: 'Sector' }, { key: 'market_cap', label: 'Market cap (Cr)', align: 'right', render: r => r.market_cap ? (r.market_cap / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 0 }) : 'n/a' }]} /></details>
        </div>}
      </Section>
      <Section title="2. Configure scan">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Companies to process" helper="100 = all of the Top 100."><Input type="number" min={1} max={100} value={f1.maxCompanies} onChange={set('maxCompanies')} /></Field>
          <Field label="Starting capital per backtest"><Input type="number" min={1} value={f1.capital} onChange={set('capital')} /></Field>
          <Field label="Backtest start date"><Input type="date" value={f1.start} onChange={set('start')} /></Field>
        </div>
        <details className="border border-line p-3 rounded-pill">
          <summary className="font-semibold cursor-pointer">Advanced settings · costs, benchmark and limits</summary>
          <div className="grid gap-3 sm:grid-cols-2 mt-3">
          <Field label="Bar size"><Select disabled value="1d"><option value="1d">Daily preview</option></Select></Field>
          <Field label="Benchmark" helper="Needed by relative-strength presets; empty skips them."><Input value={f1.benchmark} onChange={set('benchmark')} /></Field>
          <Field label="Commission per side"><Input type="number" step="any" suffix="%" value={f1.commission} onChange={set('commission')} /></Field>
          <Field label="Slippage per side"><Input type="number" step="any" suffix="%" value={f1.slippage} onChange={set('slippage')} /></Field>
          <Field label="Max active strategies per company" helper="0 = backtest every active one."><Input type="number" min={0} value={f1.maxActive} onChange={set('maxActive')} /></Field>
        </div>
        </details>
        <div className="grid gap-1 mt-3 text-[14px]">
          <label className="flex gap-2 items-center"><input type="checkbox" checked={f1.presets} onChange={tick('presets')} />Check five demo rules · SMA 20 over 50, SMA 50 over 20, EMA, RSI and MACD</label>
          <label className="flex gap-2 items-center"><input type="checkbox" checked={f1.saved} onChange={tick('saved')} />Include compatible saved strategies · long-only indicator rules without extra risk stops</label>
          <label className="flex gap-2 items-center"><input type="checkbox" checked={f1.split} onChange={tick('split')} />Train / validation / test split (rankings use the Validation window)</label>
        </div>
      </Section>
      <Section title="3. Review and run">
        <p aria-live="polite" className="font-semibold">{f1.maxCompanies} companies · ₹{f1.capital.toLocaleString('en-IN')} per test · Daily from {f1.start} · {f1.split?'Validation rankings':'Full period'}</p>
        <p className="text-base13">{[f1.presets?'Five demo rules':'',f1.saved?'Compatible saved strategies':''].filter(Boolean).join(' + ')} · {f1.maxActive||'All'} matches per company · {f1.commission}% commission · {f1.slippage}% slippage</p>
        {problem&&<p className="text-warn">{problem}</p>}
        <p className="text-chip text-muted">The preview uses synthetic weekday closes and checks SMA, EMA, RSI and MACD rules. Open an earlier scan to see the matches on its original date.</p>
        <div className="mt-3"><Button variant="primary" onClick={start} disabled={busy || !!problem}>{busy ? 'Starting…' : 'Start Top 100 scan'}</Button></div>
      </Section>
      {runs.length > 0 && <Section title="Previous runs">
        <ul className="grid gap-1">{runs.map(r => <li key={r.id} className="flex gap-3 flex-wrap items-center text-[14px]"><Link className="text-primary underline" href={`/universe/?run=${r.id}`}>{new Date(r.created_at).toLocaleString('en-IN')}</Link>
          <span className={tone(r.status)}>{phaseLabel(r.status)}</span>{r.status==='done' && r.counts && <span className="text-chip text-muted">{r.counts.companies_done}/{r.counts.companies_total} companies · {r.counts.backtests_ok} backtests · {r.counts.backtests_failed} failed</span>}</li>)}</ul></Section>}
    </div>
  );
}

function Inner() {
  const id = useSearchParams().get('run');
  return id ? <div className="grid grid-cols-1 gap-4"><Link className="text-primary underline py-1 w-fit" href="/universe/">← Edit settings or open a previous scan</Link><Dashboard id={id} /></div> : <Setup />;
}
export default function Page() { return <Suspense fallback={<Loading label="Loading…" className="text-muted p-4" />}><Inner /></Suspense>; }
