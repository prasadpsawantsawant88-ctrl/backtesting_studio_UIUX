'use client';
import {writeDraft} from '@/lib/draft';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Banner, Button, Card, Chip, Section, Select, Skeleton, SyntheticRibbon, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { api } from '@/lib/api';
import { batchRows } from '@/lib/reportRows';
import { rate, ratio, ret, signClass } from '@/lib/format';

type Row = Item & Record<string, any>;
interface Item { name: string; preset: string | null; section: string | null; id: string | null; status: string; error: string | null; windows: Record<string, Record<string, number | null>> }

interface SigItem { text: string; values: string; met: boolean; worked: { text: string; ok: boolean | null }[] }
interface SigRow { name: string; section: string | null; id: string; signal: 'long' | 'short' | 'none' | 'error'; items: SigItem[]; summary: string; stop: number | null; target: number | null }
interface Signals { instrument: string; interval: string; bar_date: string; last_close: number; checked_at: string; note: string | null; n_long: number; n_short: number; n_strategies: number; rows: SigRow[]; disclaimer: string }

function TodaySignals({ id }: { id: string }) {
  const [data, setData] = useState<Signals | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [today, setToday] = useState(false); const [all, setAll] = useState(false);
  const run = async () => {
    setBusy(true); setErr(null);
    try { setData(await api<Signals>(`/api/batches/${id}/signals?include_today=${today}`)); } catch (e: any) { setErr(e.message); setData(null); }
    setBusy(false);
  };
  const rows = (data?.rows ?? []).filter(r => all || r.signal === 'long' || r.signal === 'short');
  const n = (data?.n_long ?? 0) + (data?.n_short ?? 0);
  return (
    <div className="border border-line rounded-pill p-3 grid grid-cols-[minmax(0,1fr)] gap-3 min-w-0" aria-label="Today's signals">
      <div className="flex flex-wrap gap-3 items-center">
        <h3 className="text-section font-semibold">Can any of these be applied today?</h3>
        <Button variant="primary" onClick={run} disabled={busy}>{busy ? 'Checking latest prices…' : data ? 'Check again' : "Check today's signals"}</Button>
        <label className="text-chip text-muted flex gap-2 items-center"><input type="checkbox" checked={today} onChange={e => setToday(e.target.checked)} />Include today's bar (only after the market has closed)</label>
      </div>
      <p className="text-chip text-muted">Fetches the latest prices and checks every strategy's entry rules on the last completed bar. A signal means the strategy would place its order at the next open. It does not know about positions you already hold.</p>
      {err && <Banner kind="error" title="Could not check signals">{err}</Banner>}
      {data && <>
        <Banner kind={n > 0 ? 'info' : 'warn'} title={n > 0 ? `${n} of ${data.n_strategies} strategies have an entry signal` : `None of the ${data.n_strategies} strategies has an entry signal`}>
          {data.instrument}, {data.interval} bars, last completed bar {data.bar_date}, close {data.last_close.toLocaleString('en-IN')}. Checked {data.checked_at}.{data.note ? ' ' + data.note : ''}
        </Banner>
        <label className="text-chip text-muted flex gap-2 items-center"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Also show strategies with no signal</label>
        <DataTable<SigRow & Record<string, any>> caption="Signals on the latest bar" rows={rows as any} pageSizes={[25, 50, 100]} rowKey={r => r.id} empty="No strategy has an entry signal on the latest completed bar."
          cols={[
            { key: 'name', label: 'Strategy', render: r => <Link className="text-primary underline whitespace-nowrap" href={`/results/?id=${r.id}&batch=${id}`}>{r.name}</Link> },
            { key: 'signal', label: 'Signal', render: r => r.signal === 'long' ? <strong className="text-gain">Buy at next open</strong> : r.signal === 'short' ? <strong className="text-loss">Sell short at next open</strong> : r.signal === 'error' ? <span className="text-loss">error</span> : <span className="text-muted">none</span> },
            { key: 'section', label: 'Type', render: r => <span className="text-muted">{r.section}</span> },
            { key: 'summary', label: 'Why (click for the working)', render: r => <details><summary className="cursor-pointer text-chip">{r.summary}</summary>
              <ul className="grid gap-1 mt-1 pl-1">{r.items.map((i: SigItem, k: number) => <li key={k} className="text-chip num break-words"><strong className={i.met ? 'text-gain' : 'text-muted'}>{i.met ? 'TRUE' : 'false'}</strong> {i.text}<br /><span className="text-muted">{i.values}</span>
                {i.worked.length > 0 && <ol className="pl-3 mt-1 grid gap-0.5">{i.worked.map((w, n) => <li key={n}>{w.text}{w.ok != null && <strong className={w.ok ? 'text-gain ml-1' : 'text-loss ml-1'}>{w.ok ? 'PASS' : 'FAIL'}</strong>}</li>)}</ol>}</li>)}</ul></details> },
            { key: 'stop', label: 'Stop (from last close)', align: 'right', render: r => r.stop != null ? r.stop.toLocaleString('en-IN') : '' },
            { key: 'target', label: 'Target (from last close)', align: 'right', render: r => r.target != null ? r.target.toLocaleString('en-IN') : '' },
          ]} />
        <p className="text-chip text-muted">{data.disclaimer} Stop and target are indicative: the real ones are measured from the actual fill price.</p>
      </>}
    </div>
  );
}

function Inner() {
  const router=useRouter();
  const id = useSearchParams().get('id');
  const [b, setB] = useState<any>(null); const [err, setErr] = useState<string | null>(null);
  const [win, setWin] = useState(''); const [sec, setSec] = useState('All'); const [only, setOnly] = useState<'all' | 'traded' | 'failed'>('all');
  useEffect(() => {
    if (!id) return;
    setErr(null);
    let stop = false;
    const tick = async () => { try { const r = await api(`/api/batches/${id}`); if (stop) return; setB(r); if (r.status === 'running' || r.status === 'queued') setTimeout(tick, 1500); } catch (e: any) { setErr(e.message); } };
    tick(); return () => { stop = true; };
  }, [id]);
  const items: Item[] = b?.items ?? [];
  const windows = useMemo(() => Array.from(new Set(items.flatMap(i => Object.keys(i.windows)))), [items]);
  const w = win && windows.includes(win) ? win : windows[0] ?? '';
  const rows = useMemo(() => batchRows(items, w, sec, only) as Row[], [items, sec, only, w]);
  const exportQuery = `&window=${encodeURIComponent(w)}&type=${encodeURIComponent(sec)}&show=${only}`;
  if (!id) return <Card><div className="grid gap-3 p-4 lg:p-6"><Section title="Choose strategies to compare" /><p>Run multiple strategies on one stock to see their results here.</p><Link className="text-primary underline" href="/new/?mode=multiple">Set up multiple strategies</Link></div></Card>;
  if (err) return <Banner kind="error" title="Could not load this batch">{err} <Link className="underline" href="/new/?mode=multiple">Return to setup</Link></Banner>;
  if (!b) return <Skeleton h={300} />;
  const done = items.filter(i => i.status === 'done').length, failed = items.filter(i => i.status === 'failed').length, skipped = items.filter(i => i.status === 'skipped').length;
  const sections = Array.from(new Set(items.map(i => i.section).filter(Boolean))) as string[];
  const bh = rows.find(r => r.buy_hold_pct != null)?.buy_hold_pct;
  return (
    <Card>
      {b.synthetic && <div className="px-4 lg:px-6 pt-4 lg:pt-6"><SyntheticRibbon /></div>}
      <div className="p-4 lg:p-6 grid grid-cols-[minmax(0,1fr)] gap-4">
        <Section title={`${items.length} strategies on ${b.instrument}`} />
        {b.setup&&<div><Button onClick={()=>{
          const draft=crypto.randomUUID();
          writeDraft(draft,{...b.setup,multi:true,asset:null,step:1,data:b.data,evaluation:b.evaluation});
          router.push('/new/?mode=multiple&draft='+draft+'#configure');
        }}>Edit and rerun batch</Button></div>}
        <p className="text-body">{b.data?.start} to {b.data?.end} · {b.evaluation?.mode === 'split' ? 'train / validation / test split' : 'single exploratory run'} · {done} finished{failed ? `, ${failed} failed` : ''}{skipped ? `, ${skipped} skipped (they need a benchmark)` : ''}{b.status === 'cancelled' ? ' (cancelled)' : ''}</p>
        {(b.status === 'running' || b.status === 'queued') && <Banner kind="info">{b.message} ({b.progress}%). Finished strategies already appear below.</Banner>}
        <Banner kind="warn" title="This is a screen, not a ranking of what will work">You tested {items.length} strategies on the same prices, so the best-looking ones are partly luck. {b.evaluation?.mode === 'split' ? 'Use the validation window to shortlist, then look at the test window once.' : 'Re-run with a train / validation / test split before trusting any of these.'} Open a strategy to see exactly why each trade happened.</Banner>
        {done > 0 && rows.length > 0 && <div className="flex gap-3 flex-wrap items-center">
          <a href={`/api/batches/${id}/report?format=pdf${exportQuery}`}><Button variant="primary">Download summary (PDF)</Button></a>
          <a href={`/api/batches/${id}/report?format=xlsx${exportQuery}`}><Button>Download Excel (strategy summaries)</Button></a>
          <span className="text-chip text-muted">Downloads hold the {rows.length} rows that match the filters below, without trades.{windows.length > 1 ? ` Figures are for the ${w} window.` : ''}</span>
        </div>}
        {done > 0 && !b.synthetic && b.status !== 'running' && b.status !== 'queued' && <TodaySignals id={id as string} />}
        {done > 0 && b.synthetic && <p className="text-chip text-muted">Today's signals are not available for synthetic demo data.</p>}
        <div className="flex gap-3 flex-wrap items-end">
          {windows.length > 1 && <label className="text-chip text-muted">Window<Select value={w} onChange={e => setWin(e.target.value)}>{windows.map(x => <option key={x}>{x}</option>)}</Select></label>}
          <div className="flex gap-[7px] flex-wrap items-center" role="group" aria-label="Section"><span className="text-chip text-muted">Type</span>{['All', ...sections].map(x => <Chip key={x} active={sec === x} onClick={() => setSec(x)}>{x}</Chip>)}</div>
          <div className="flex gap-[7px] flex-wrap items-center" role="group" aria-label="Show"><span className="text-chip text-muted">Show</span>
            <Chip active={only === 'all'} onClick={() => setOnly('all')}>All</Chip><Chip active={only === 'traded'} onClick={() => setOnly('traded')}>Made trades</Chip>{failed + skipped > 0 && <Chip active={only === 'failed'} onClick={() => setOnly('failed')}>Failed or skipped</Chip>}</div>
        </div>
        {bh != null && <p className="text-base13 text-body">Buy and hold over the same window: <strong className={signClass(bh)}>{ret(bh)}</strong> (executable, after costs).</p>}
        <DataTable<Row> caption="Strategy results" rows={rows} pageSizes={[50, 100, 200]} rowKey={r => r.id ?? r.name} empty="Nothing matches this filter."
          cols={[
            { key: 'name', label: 'Strategy', render: r => r.id && r.status === 'done' ? <Link className="text-primary underline whitespace-nowrap" href={`/results/?id=${r.id}&batch=${id}`}>{r.name}</Link> : <span title={r.error ?? ''}>{r.name}</span> },
            { key: 'section', label: 'Type', render: r => <span className="text-muted">{r.section}</span> },
            { key: 'status', label: 'Status', render: r => r.status === 'done' ? (r.n_trades === 0 ? <StatusBadge tone="warn">No trades</StatusBadge> : <StatusBadge tone="good">Done</StatusBadge>) : <StatusBadge tone={r.status === 'failed' ? 'bad' : 'muted'} title={r.error ?? ''}>{r.status[0].toUpperCase() + r.status.slice(1)}{r.error ? `: ${r.error.slice(0, 60)}` : ''}</StatusBadge> },
            { key: 'total_return_pct', label: 'Return', align: 'right', render: r => <span className={signClass(r.total_return_pct)}>{ret(r.total_return_pct)}</span> },
            { key: 'cagr_pct', label: 'CAGR', align: 'right', render: r => rate(r.cagr_pct) },
            { key: 'sharpe', label: 'Sharpe', align: 'right', render: r => ratio(r.sharpe) },
            { key: 'max_drawdown_pct', label: 'Max drawdown', align: 'right', render: r => rate(r.max_drawdown_pct) },
            { key: 'n_trades', label: 'Trades', align: 'right' },
            { key: 'win_rate_pct', label: 'Win rate', align: 'right', render: r => rate(r.win_rate_pct) },
            { key: 'profit_factor', label: 'Profit factor', align: 'right', render: r => ratio(r.profit_factor) },
            { key: 'exposure_pct', label: 'Time in market', align: 'right', render: r => rate(r.exposure_pct) },
          ]} />
        <p className="text-chip text-muted">Each strategy is also saved as its own backtest in Run history in this browser. Strategies with only a few trades have statistics too noisy to compare.</p>
      </div>
    </Card>
  );
}

export default function Batch() { return <Suspense fallback={<Skeleton h={300} />}><Inner /></Suspense>; }
