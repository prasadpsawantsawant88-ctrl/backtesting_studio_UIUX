'use client';
import {workspace} from "@/lib/workspace";
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Input, Banner, Button, Card, Chip, Empty, LegendChip, Section } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { ChartFrame, Plot, lineTrace, useTokens } from '@/components/Plot';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import { evalKind } from '@/lib/analytics';
import { differences, runNames } from '@/lib/comparability';
import { dateOnly, rate, ratio, ret, signClass } from '@/lib/format';

export default function Compare() {
  const { toast } = useApp(); const t = useTokens();
  const [list, setList] = useState<any[]>([]); const [sel, setSel] = useState<string[]>([]);
  const [table, setTable] = useState<any>(null); const [curves, setCurves] = useState<{ id: string; label: string; eq: { date: string; equity: number }[] }[]>([]);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  useEffect(() => { api('/api/backtests').then(l => setList(l.filter((x: any) => x.status === 'done'))).catch(() => {}); }, []);
  const [saved,setSaved]=useState<string[][]>([]);
  useEffect(()=>{setSaved(JSON.parse(workspace.getItem('preview.comparisons')||'[]'))},[]);
  function saveGroups(groups:string[][]){
    try{workspace.setItem('preview.comparisons',JSON.stringify(groups));setSaved(groups)}
    catch{toast('Browser storage is full.','error')}
  }
  const [library,setLibrary]=useState(false);
  const [scan,setScan]=useState('');
  const [search,setSearch]=useState('');
  const visible=list.filter(l=>sel.includes(l.id)||(l.name+' '+l.instrument).toLowerCase().includes(search.trim().toLowerCase()));
  useEffect(()=>{
    if(!list.length)return;
    const restore=()=>{
      setLibrary(new URLSearchParams(location.search).has("library"));
      setScan(new URLSearchParams(location.search).get('scan')||'');
      const keys=new URLSearchParams(location.search).get('ids')?.split(',')??[];
      const ids=Array.from(new Set(keys.filter(key=>list.some(l=>l.id===key)))).slice(0,6);
      setSel(ids);setTable(null);setCurves([]);
      if(ids.length>=2)go(ids);
    };
    restore();window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[list]);
  const toggle=(id:string)=>{
    if(!sel.includes(id)&&sel.length===6){toast('Select up to six runs.','error');return}
    const ids=sel.includes(id)?sel.filter(x=>x!==id):[...sel,id];
    history.replaceState(null,'','/compare/?ids='+ids.join(',')+(library?'&library=1':'')+(scan?'&scan='+encodeURIComponent(scan):''));
    setTable(null);setCurves([]);setSel(ids);
  };
  const go = async (ids:string[]) => {
    try {
      setTable(await api('/api/backtests/compare', { method: 'POST', body: { ids } }));
      const res = await Promise.all(ids.map(id => api(`/api/backtests/${id}/results`)));
      setCurves(res.flatMap((r: any) => r.runs.map((run: any) => ({ id: r.id, label: run.label, eq: run.equity }))));
    } catch (e: any) { toast(e.message, 'error'); }
  };
  const palette = ['teal-line', 'benchmark', 'plum', 'blue', 'red-line', 'ink'].map((k, i) => t[k] ?? ['#2f6fb0', '#c4682c', '#2e8b6a', '#8a5aa8', '#b08a1e', '#5b6b7b'][i]);
  const names = runNames(list);
  const series = (c: { id: string; label: string }) => `${names[c.id] ?? c.id} (${evalKind(c.label)})`;
  const notes = table ? differences(table.rows, id => names[id] ?? id) : [];
  const traces = useMemo(() => (!t.grid ? [] : curves.map((c, i) => lineTrace(c.eq.map(p => p.date), c.eq.map(p => p.equity), palette[i % 6], { name: series(c), hover: '₹%{y:,.0f}', hidden: hidden[c.id + c.label] }))), [curves, t, hidden, list]);
  return (
    <Card><div className="p-4 lg:p-6 grid grid-cols-1 gap-5">
      {library&&<Link className="text-primary underline" href="/library/">Back to library</Link>}
      {scan&&<Link className="text-primary underline" href={"/universe/?run="+encodeURIComponent(scan)}>Back to scan</Link>}
      <Banner kind="warn">This table ranks nothing and picks no winner. Choosing the best of several backtests on the same period inflates apparent performance; use a validation window to choose and look at the test window once.</Banner>
      {saved.length>0&&<section className="grid gap-2"><h2 className="text-section font-semibold">Saved comparisons</h2>
      {saved.map(group=><div key={group.join(',')} className="flex gap-3 items-center flex-wrap">
        {group.every(id=>names[id])?<a className="text-primary underline" href={'/compare/?ids='+group.join(',')}>{group.map(id=>names[id]).join(' vs ')}</a>:<span>One or more runs were deleted</span>}
        <button className="text-muted underline" onClick={()=>saveGroups(saved.filter(item=>item!==group))}>Remove</button>
      </div>)}</section>}
      <Section title="Choose up to 6 saved backtests"  />
      {list.length === 0 ? <Empty icon="compare" text="Run at least two backtests to compare them." /> : <>
        <Input type="search" aria-label="Search runs" placeholder="Search by strategy or symbol" value={search} onChange={e=>setSearch(e.target.value)}/>
        <div>{sel.length} of 6 selected</div>
        <div className="flex flex-wrap gap-2 max-h-52 overflow-y-auto">{[...visible].sort((a,b)=>Number(sel.includes(b.id))-Number(sel.includes(a.id))).map(l => <Chip key={l.id} active={sel.includes(l.id)} onClick={() => toggle(l.id)}>{names[l.id]} · {dateOnly(l.created_at).replaceAll("-", "‑")}</Chip>)}</div>
        <div><Button variant="primary" disabled={sel.length < 2} why="Select at least two backtests." onClick={()=>go(sel)}>Compare</Button>{sel.length<2&&<p className="m-0 mt-1 text-chip text-muted">Select at least two backtests.</p>}</div></>}
      {table && <>
        <div><Button disabled={saved.some(group=>group.join()===sel.join())} onClick={()=>saveGroups([sel,...saved])}>{saved.some(group=>group.join()===sel.join())?'Comparison saved':'Save comparison'}</Button></div>
        <section aria-label="Before you compare" className="border border-line rounded-card p-4 grid gap-2 text-base13">
          <h2 className="text-section font-semibold">{notes.length ? 'Check before comparing' : 'Like for like on the basics'}</h2>
          {notes.length ? <dl className="grid gap-2">{notes.map(n => <div key={n.title}><dt className="font-semibold text-warn">{n.title}</dt><dd>{n.detail}</dd></div>)}</dl>
            : <p>These rows share the company, period, test stage, starting capital and charges.</p>}
        </section>
        <DataTable caption="Comparison of saved backtests (unranked)" rows={table.rows} pageSizes={[25, 50]} rowKey={(r: any, i) => r.id + r.window + i}
          cols={[{ key: 'strategy', label: 'Strategy', render: (r: any) => <Link className="text-primary underline max-sm:block max-sm:w-[30vw]" href={`/results/?id=${r.id}&compare=${sel.join(',')}${library?'&library=1':''}${scan?'&scan='+encodeURIComponent(scan):''}`}>{names[r.id] ?? r.strategy}</Link> },
            { key: 'total_return_pct', label: 'Return', align: 'right', render: (r: any) => <span className={signClass(r.total_return_pct)}>{ret(r.total_return_pct)}</span> },
            { key: 'cagr_pct', label: 'CAGR', align: 'right', render: (r: any) => ret(r.cagr_pct) }, { key: 'sharpe', label: 'Sharpe', align: 'right', render: (r: any) => ratio(r.sharpe) },
            { key: 'max_drawdown_pct', label: 'Max drawdown', align: 'right', render: (r: any) => ret(r.max_drawdown_pct) }, { key: 'n_trades', label: 'Trades', align: 'right' },
            { key: 'window', label: 'Window', render: (r: any) => evalKind(r.window) }, { key: 'start', label: 'Period', render: (r: any) => dateOnly(r.start)+' to '+dateOnly(r.end) },
            { key: 'profit_factor', label: 'Profit factor', align: 'right', render: (r: any) => ratio(r.profit_factor) }, { key: 'exposure_pct', label: 'Exposure', align: 'right', render: (r: any) => rate(r.exposure_pct) },
            { key: 'fees_inr', label: 'Fees', align: 'right', render: (r: any) => (r.fees_inr == null ? 'n/a' : Math.round(r.fees_inr).toLocaleString('en-IN')) },
            { key: 'benchmark_return_pct', label: 'Benchmark', align: 'right', render: (r: any) => (r.benchmark_return_pct == null ? 'n/a' : ret(r.benchmark_return_pct)) },
            { key: 'buy_hold_executable_pct', label: 'Buy and hold', align: 'right', render: (r: any) => ret(r.buy_hold_executable_pct) },
            { key: 'return_at_2x_costs_pct', label: 'Return at 2x costs', align: 'right', render: (r: any) => (r.return_at_2x_costs_pct == null ? 'n/a' : ret(r.return_at_2x_costs_pct)) }]} />
        <p className="text-chip text-muted">{table.note}</p>
        <Section title="Equity curves" />
        <div className="flex flex-wrap gap-[7px]">{curves.map((c, i) => <LegendChip key={c.id + c.label} color={palette[i % 6]} label={series(c)} off={hidden[c.id + c.label]} onClick={() => setHidden(h => ({ ...h, [c.id + c.label]: !h[c.id + c.label] }))} />)}</div>
        <ChartFrame caption="Equity curves" columns={['Series', 'Final equity']} rows={curves.map(c => [series(c), Math.round(c.eq[c.eq.length - 1].equity).toLocaleString('en-IN')])}>
          <Plot data={traces} height={340} layout={{ showlegend: false, yaxis: { tickprefix: '₹', tickformat: ',.0f' } }} />
        </ChartFrame>
        <p className="text-chip text-muted">Curves from different periods are not directly comparable; each starts at its own starting capital.</p>
      </>}
    </div></Card>
  );
}
