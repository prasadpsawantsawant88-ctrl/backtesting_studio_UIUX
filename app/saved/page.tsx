'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Input, Button, Card, Empty, Skeleton, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import { dateOnly } from '@/lib/format';

export default function Saved() {
  const { toast } = useApp(); const [rows, setRows] = useState<any[] | null>(null);
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState<string[]>([]);
  const [scans,setScans]=useState<any[]>([]);
  const [batches,setBatches]=useState<any[]>([]);
  const load = () => Promise.all([api('/api/backtests'),api('/api/batches'),api('/api/universe/runs')]).then(([items,groups,history])=>{setScans(history);setRows(items);setBatches(groups)}).catch(e => { setRows([]); toast(e.message, 'error'); });
  useEffect(() => { load(); }, []);
  const del = async (id: string) => { if (!confirm('Delete this saved backtest permanently?')) return; try { await api(`/api/backtests/${id}`, { method: 'DELETE' }); toast('Backtest deleted.'); load(); } catch (e: any) { toast(e.message, 'error'); } };
  const clear = async () => {
    if (!confirm(`Clear ALL ${rows?.length ?? 0} saved backtests and batch results permanently? Your saved strategies are kept.`)) return;
    try { const r = await api<{ deleted: number }>('/api/backtests', { method: 'DELETE' }); toast(`Cleared ${r.deleted} saved backtests.`); } catch (e: any) { toast(e.message, 'error'); }
    load();
  };
  if (rows == null) return <Skeleton h={200} />;
  const visible=rows.filter(r=>(r.name+' '+r.instrument).toLowerCase().includes(search.trim().toLowerCase()));
  const ids=selected.filter(id=>rows.some(r=>r.id===id));
  return (
    <Card><div className="p-4 lg:p-6 grid grid-cols-1 gap-4">
      {scans.length>0&&<details><summary className="cursor-pointer font-semibold">Saved scans ({scans.length})</summary>
      {scans.map(s=><Link key={s.id} className="block py-2 text-primary underline" href={'/universe/?run='+s.id}>{new Date(s.created_at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})} · {s.counts.active_found} matches</Link>)}</details>}
      {batches.length>0&&<section><h2 className="text-section font-semibold">Batch results</h2>
        <ul className="divide-y divide-line max-h-48 overflow-auto">{batches.map(b=><li key={b.id} className="py-2 flex flex-wrap gap-3">
          <Link className="text-primary underline" href={'/batch/?id='+b.id}>{b.instrument} · {b.count} runs</Link>
          <span className="text-muted">{new Date(b.date).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})} · {b.status}</span>
        </li>)}</ul></section>}
      <Input type="search"  aria-label="Search runs" placeholder="Find a run by symbol or strategy" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="flex flex-wrap items-center gap-3"><span>{ids.length} of 6 selected</span>
      {ids.length>=2?<Link className="text-primary underline" href={'/compare/?ids='+ids.join(',')}>Compare selected</Link>:<span className="text-muted">Select at least two runs to compare.</span>}
      {!!ids.length&&<Button onClick={()=>setSelected([])}>Clear selection</Button>}</div>
      {rows.length > 0 && <div className="flex justify-end"><Button variant="danger" onClick={clear}>Clear all saved research</Button></div>}
      {rows.length === 0 ? <Empty icon="saved" text="Nothing saved yet. Every completed backtest appears here." action={<Link href="/new/"><Button variant="primary">New backtest</Button></Link>} /> :
        <DataTable caption="Saved backtests" rows={visible} initialSort={{ key: 'created_at', desc: true }} rowKey={r => r.id}
          cols={[{key:'select',label:'Compare',render:r=><input aria-label={'Select '+r.name+' '+r.instrument} type="checkbox" checked={ids.includes(r.id)} disabled={r.status!=='done'||(ids.length===6&&!ids.includes(r.id))} onChange={()=>setSelected(ids.includes(r.id)?ids.filter(id=>id!==r.id):[...ids,r.id])}/>},{ key: 'name', label: 'Strategy' }, { key: 'instrument', label: 'Instrument' }, { key: 'created_at', label: 'Created', render: r => dateOnly(r.created_at) },
            { key: 'status', label: 'Status', render: r => <StatusBadge tone={r.status==='done'?'good':r.status==='failed'?'bad':'muted'}>{r.status[0].toUpperCase()+r.status.slice(1)}</StatusBadge> },
            { key: 'id', label: '', render: r => <span className="flex gap-2">{r.status === 'done' && <Link className="text-primary underline" href={`/results/?id=${r.id}`} aria-label={`Open ${r.name} ${r.instrument}`}>Open</Link>}<button className="text-loss underline" onClick={() => del(r.id)}>Delete</button></span> }]} />}
    </div></Card>
  );
}
