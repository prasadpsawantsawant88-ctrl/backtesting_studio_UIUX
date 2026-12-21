'use client';
// Top 100 run: for each of the Top 100 Nifty 500 companies, backtest only the strategies whose buy rules are true today.
import {TrackButton} from '@/components/Tracker';
import {barDate} from '@/lib/signals';
import {Modes} from '@/components/Modes';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Banner, Button, Field, Input, Select } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';

interface Company { rank: number; symbol: string; name: string; sector: string | null; market_cap: number | null }
interface Top100 { as_of: string | null; source: string; count: number; companies: Company[]; warning: string | null; stale?: boolean; age_days?: number; refresh?: { state: string; message: string; done: number; total: number } }
interface RunStrategy { name: string; status: string; error: string | null; id: string | null; activation: string }
interface RunCompany { rank: number; symbol: string; name: string; status: string; error: string | null; scan: { checked: number; active: number; bar_date: string } | null; strategies: RunStrategy[] }
interface Counts { companies_total: number; companies_done: number; companies_ok: number; companies_no_active: number; companies_failed: number; active_found: number; backtests_ok: number; backtests_failed: number; backtests_skipped: number }
interface Run { id: string; status: string; message: string; created_at: string; elapsed_s: number; counts: Counts; companies: RunCompany[]; log: string[]; notes: string[]; universe: { source: string; as_of: string; warning: string | null } | null;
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
  return <section className="border border-line p-4 grid gap-3 grid-cols-[minmax(0,1fr)] min-w-0"><h3 className="text-[18px] font-semibold">{title}</h3>{children}</section>;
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

function Results({ run }: { run: Run }) {
  const [data, setData] = useState<{ rows: Row[]; summary: Summary } | null>(null);
  const [minTrades, setMinTrades] = useState(5);
  const [flt, setFlt] = useState({ company: '', strategy: '', status: 'all', cagrMin: '', sharpeMin: '', winMin: '', ddMax: '' });
  const live = run.status === 'running' ? run.counts.backtests_ok : -1;
  useEffect(() => { api<{ rows: Row[]; summary: Summary }>(`/api/universe/runs/${run.id}/results?min_trades=${minTrades}`).then(setData).catch(() => setData(null)); }, [run.id, run.status, live, minTrades]);
  const rows = useMemo(() => (data?.rows ?? []).filter(r => {
    const num = (s: string) => (s.trim() === '' ? null : +s);
    const cagr = num(flt.cagrMin), sh = num(flt.sharpeMin), win = num(flt.winMin), dd = num(flt.ddMax);
    return (!flt.company || (r.company + ' ' + r.symbol).toLowerCase().includes(flt.company.toLowerCase())) && (!flt.strategy || r.strategy.toLowerCase().includes(flt.strategy.toLowerCase()))
      && (flt.status === 'all' || r.status === flt.status) && (cagr == null || (r.cagr_pct ?? -1e9) >= cagr) && (sh == null || (r.sharpe ?? -1e9) >= sh)
      && (win == null || (r.win_rate_pct ?? -1e9) >= win) && (dd == null || Math.abs(r.max_drawdown_pct ?? 1e9) <= dd);
  }), [data, flt]);
  if (!data) return null;
  const s = data.summary; const c = s.counts;
  const setF = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFlt(x => ({ ...x, [k]: e.target.value }));
  return (
    <Section title="Consolidated results">
      <div className="grid gap-3 grid-cols-[minmax(0,1fr)]">
        <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
          <Tile label="Companies processed" value={`${c.companies_done} / ${c.companies_total}`} />
          <Tile label="Active strategy configurations" value={c.active_found} sub="buy signal on the last bar" />
          <Tile label="Successful backtests" value={c.backtests_ok} />
          <Tile label="Failed backtests" value={c.backtests_failed} />
          <Tile label="Companies with no active strategies" value={c.companies_no_active} />
          <Tile label="Companies that failed" value={c.companies_failed} />
          <Tile label="Best strategy overall" value={s.best_strategy ? s.best_strategy.strategy : 'n/a'} sub={s.best_strategy ? `median CAGR ${f(s.best_strategy.median_cagr_pct)}% across ${s.best_strategy.companies} companies` : undefined} />
          <Tile label="Rankings use" value={`≥ ${s.min_trades} trades`} sub={`${s.ranked_rows} results qualify`} />
        </div>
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
        <h4 id="matches" className="font-semibold">Filter scan results</h4>
        <div className="grid gap-2 grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
          <Field label="Company"><Input value={flt.company} onChange={setF('company')} placeholder="name or symbol" /></Field>
          <Field label="Strategy"><Input value={flt.strategy} onChange={setF('strategy')} placeholder="name" /></Field>
          <Field label="Status"><Select value={flt.status} onChange={setF('status')}><option value="all">All</option><option value="done">Done</option><option value="failed">Failed</option><option value="queued">Waiting</option></Select></Field>
          <Field label="CAGR at least %"><Input type="number" value={flt.cagrMin} onChange={setF('cagrMin')} /></Field>
          <Field label="Sharpe at least"><Input type="number" value={flt.sharpeMin} onChange={setF('sharpeMin')} /></Field>
          <Field label="Win rate at least %"><Input type="number" value={flt.winMin} onChange={setF('winMin')} /></Field>
          <Field label="Max drawdown at most %"><Input type="number" value={flt.ddMax} onChange={setF('ddMax')} /></Field>
        </div>
        <div className="flex gap-3 flex-wrap items-center">
          <a href={`/api/universe/runs/${run.id}/export?format=xlsx&min_trades=${minTrades}`}><Button variant="primary">Export Excel</Button></a>
          <a href={`/api/universe/runs/${run.id}/export?format=csv`}><Button>Export CSV</Button></a>
          <span className="text-chip text-muted">{rows.length} of {data.rows.length} rows shown</span>
        </div>
        <h3 className="text-section font-semibold">{(run as any).signalDay!=null?'Entry matches · '+barDate((run as any).signalDay):'Archived sample results'}</h3>
        <p className="text-base13 text-muted">{(run as any).signalDay!=null?'Save to the library or track on the dashboard. Record a purchase separately after a simulated fill.':'Run a new scan to enable indicator tracking.'}</p>
        <DataTable<Row> caption="Company and strategy results" rows={rows} rowKey={(r, i) => (r.backtest_id ?? '') + i} pageSizes={[25, 50, 100]} initialSort={{ key: 'sharpe', desc: true }} empty="No result matches the filters."
          cols={[{ key: 'company', label: 'Company', render: r => <div className="py-2"><strong>{r.symbol}</strong><div className="max-w-[145px] truncate text-chip text-muted" title={r.company}>{r.company}</div></div> },{key:'track',label:'Strategy actions',render:r=>r.backtest_id&&r.signalDay!=null?<TrackButton id={r.backtest_id} scan={run.id} />:'—'}, { key: 'strategy', label: 'Strategy', render: r => r.backtest_id ? <Link className="text-primary underline" href={`/results/?id=${r.backtest_id}&scan=${run.id}`}>{r.strategy}</Link> : r.strategy },
            { key: 'status', label: 'Status', render: r => <span className={tone(r.status)} title={r.error ?? ''}>{STATUS[r.status] ?? r.status}</span> }, { key: 'activation', label: 'Activation', render: r => <span className="text-chip text-muted">{r.activation}</span> },
            { key: 'start', label: 'From' }, { key: 'end', label: 'To' },
            { key: 'total_return_pct', label: 'Return %', align: 'right', render: r => f(r.total_return_pct) }, { key: 'cagr_pct', label: 'CAGR %', align: 'right', render: r => f(r.cagr_pct) },
            { key: 'win_rate_pct', label: 'Win %', align: 'right', render: r => f(r.win_rate_pct, 1) }, { key: 'n_trades', label: 'Trades', align: 'right' },
            { key: 'max_drawdown_pct', label: 'Max DD %', align: 'right', render: r => f(r.max_drawdown_pct) }, { key: 'sharpe', label: 'Sharpe', align: 'right', render: r => f(r.sharpe) },
            { key: 'profit_factor', label: 'Profit factor', align: 'right', render: r => f(r.profit_factor) }, { key: 'avg_winner_inr', label: 'Avg profit / winning trade', align: 'right', render: r => f(r.avg_winner_inr, 0) },
            { key: 'avg_loser_inr', label: 'Avg loss / losing trade', align: 'right', render: r => f(r.avg_loser_inr, 0) }]} />
        {s.no_active.length > 0 && <details><summary className="cursor-pointer font-semibold">{s.no_active.length} companies with No Active Strategies</summary><p className="text-chip text-muted mt-1">{s.no_active.map(x => x.company).join(', ')}</p></details>}
        {s.failed_companies.length > 0 && <details open><summary className="cursor-pointer font-semibold text-loss">{s.failed_companies.length} companies failed</summary><ul className="text-chip mt-1 grid gap-0.5">{s.failed_companies.map(x => <li key={x.symbol}><strong>{x.company}</strong>: {x.error}</li>)}</ul></details>}
      </div>
    </Section>
  );
}

function Dashboard({ id }: { id: string }) {
  const [run, setRun] = useState<Run | null>(null); const [err, setErr] = useState<string | null>(null); const { toast } = useApp();
  const load = useCallback(() => api<Run>(`/api/universe/runs/${id}`).then(setRun).catch(e => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  const active = run?.status === 'running' || run?.status === 'queued';
  useEffect(() => { if (!active) return; const t = setInterval(load, 2000); return () => clearInterval(t); }, [active, load]);
  const act = async (path: string, ok: string) => { try { await api(path, { method: 'POST' }); toast(ok); load(); } catch (e: any) { toast(e.message, 'error'); } };
  if (err) return <Banner kind="error" title="Could not load the run">{err}</Banner>;
  if (!run) return <p className="text-muted">Loading…</p>;
  const c = run.counts; const pct = c.companies_total ? Math.round(100 * c.companies_done / c.companies_total) : 0;
  const cur = run.current;
  return (
    <div className="grid gap-4 grid-cols-[minmax(0,1fr)]">
      <Section title={`Run ${run.id}: ${STATUS[run.status] ?? run.status}`}>
        <div className="grid gap-3 grid-cols-[minmax(0,1fr)]">
          <div><div className="flex justify-between text-chip"><span>Overall progress: {c.companies_done} / {c.companies_total} companies</span><span className="num">{pct}%</span></div>
            <div className="h-3 bg-canvas border border-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div></div>
          <div className="flex flex-wrap gap-4"><span className="text-chip text-muted">{run.message}</span>
          <a className="text-primary underline" href="#matches">Jump to matches</a>
          <Link className="text-primary underline" href="/">Tracked strategies</Link></div>
          <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
            <Tile label="Total companies" value={c.companies_total} /><Tile label="Completed" value={c.companies_done} /><Tile label="Remaining" value={c.companies_total - c.companies_done} /><Tile label="Elapsed" value={dur(run.elapsed_s)} />
            <Tile label="Currently processing" value={cur.company ?? 'none'} /><Tile label="Current strategy" value={cur.strategy ?? 'none'} />
            <Tile label="Active strategies (this company)" value={cur.active} sub={`${cur.done} / ${cur.active} completed`} /><Tile label="Active strategies found (all)" value={c.active_found} />
            <Tile label="Backtested successfully" value={c.backtests_ok} /><Tile label="Failed backtests" value={c.backtests_failed} /><Tile label="No active strategies" value={c.companies_no_active} /><Tile label="Companies failed" value={c.companies_failed} />
          </div>
          <div className="flex gap-3 flex-wrap">
            {active && <Button onClick={() => act(`/api/universe/runs/${id}/cancel`, 'Cancelling after the current backtest.')}>Cancel</Button>}
            {!active && run.status !== 'done' && <Button variant="primary" onClick={() => act(`/api/universe/runs/${id}/resume`, 'Resuming; finished work is kept.')}>Resume</Button>}
            {!active && (c.backtests_failed > 0 || c.companies_failed > 0) && <Button onClick={() => act(`/api/universe/runs/${id}/resume?retry_failed=true`, 'Retrying the failed items.')}>Retry failed items</Button>}
          </div>
          {run.universe?.warning && <Banner kind="warn" title="Universe note">{run.universe.warning}</Banner>}
          {run.notes.length > 0 && <Banner kind="info" title="Notes">{run.notes.slice(0, 3).join(' ')}{run.notes.length > 3 ? ` (+${run.notes.length - 3} more)` : ''}</Banner>}
          <details open={active}><summary className="cursor-pointer font-semibold">Live status</summary>
            <pre className="text-[12px] bg-canvas border border-line p-2 max-h-60 overflow-auto whitespace-pre-wrap">{run.log.slice(-40).join('\n')}</pre></details>
          <details><summary className="cursor-pointer font-semibold">Companies ({c.companies_total})</summary>
            <DataTable<RunCompany & Record<string, any>> caption="Company progress" rows={run.companies as any} rowKey={r => r.symbol} pageSizes={[25, 50, 100]} initialSort={{ key: 'rank' }}
              cols={[{ key: 'rank', label: '#', align: 'right' }, { key: 'name', label: 'Company', render: r => <span title={r.symbol}>{r.name}</span> },
                { key: 'status', label: 'Status', render: r => <span className={tone(r.status)} title={r.error ?? ''}>{STATUS[r.status] ?? r.status}{r.error ? `: ${r.error.slice(0, 60)}` : ''}</span> },
                { key: 'checked', label: 'Checked', align: 'right', render: r => r.scan?.checked ?? '' }, { key: 'active', label: 'Active', align: 'right', render: r => r.scan?.active ?? '' },
                { key: 'done', label: 'Backtested', align: 'right', render: r => r.strategies.filter((s: RunStrategy) => s.status === 'done').length }, { key: 'failed', label: 'Failed', align: 'right', render: r => r.strategies.filter((s: RunStrategy) => s.status === 'failed').length }]} /></details>
        </div>
      </Section>
      <Results run={run} />
    </div>
  );
}

function Setup() {
  const { strategy, data, evaluation, toast } = useApp(); const router = useRouter();
  const [top, setTop] = useState<Top100 | null>(null); const [runs, setRuns] = useState<{ id: string; created_at: string; status: string; n_companies: number; counts: Counts | null }[]>([]);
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
  useEffect(() => { loadTop(); api<any[]>('/api/universe/runs').then(setRuns).catch(() => {}); }, [loadTop]);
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
    <div className="grid gap-4 grid-cols-[minmax(0,1fr)]">
      <Modes mode="scan" disabled={busy}/>
      <Banner kind="info" title="Daily signal preview">Only companies matching an entry rule on the latest simulated weekday appear in the results. Track a match to follow it on your dashboard. Saving only adds it to the strategy library. Returns and risk metrics are sample backtests. No live prices or trades.</Banner>
      <Section title="Company universe">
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
        <div className="grid gap-3 sm:grid-cols-3">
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
        <div className="mt-3"><Button variant="primary" onClick={start} disabled={busy || !!problem}>{busy ? 'Starting…' : 'Start the Top 100 run'}</Button></div>
      </Section>
      {runs.length > 0 && <Section title="Previous runs">
        <ul className="grid gap-1">{runs.map(r => <li key={r.id} className="flex gap-3 flex-wrap items-center text-[14px]"><Link className="text-primary underline" href={`/universe/?run=${r.id}`}>{r.id}</Link><span className="text-muted">{new Date(r.created_at).toLocaleString('en-IN')}</span>
          <span className={tone(r.status)}>{STATUS[r.status] ?? r.status}</span>{r.counts && <span className="text-chip text-muted">{r.counts.companies_done}/{r.counts.companies_total} companies · {r.counts.backtests_ok} backtests · {r.counts.backtests_failed} failed</span>}</li>)}</ul></Section>}
    </div>
  );
}

function Inner() {
  const id = useSearchParams().get('run');
  return id ? <div className="grid gap-3"><Link className="text-primary underline" href="/universe/">← Edit settings or open a previous scan</Link><Dashboard id={id} /></div> : <Setup />;
}
export default function Page() { return <Suspense fallback={<p className="text-muted p-4">Loading…</p>}><Inner /></Suspense>; }
