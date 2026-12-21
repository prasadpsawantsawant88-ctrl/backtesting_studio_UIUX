'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Banner, Button, Card, Chip, Empty, Skeleton } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import { dateOnly } from '@/lib/format';

export default function Saved() {
  const { toast } = useApp(); const [rows, setRows] = useState<any[] | null>(null);
  const load = () => api('/api/backtests').then(setRows).catch(e => { setRows([]); toast(e.message, 'error'); });
  useEffect(() => { load(); }, []);
  const del = async (id: string) => { if (!confirm('Delete this saved backtest permanently?')) return; await api(`/api/backtests/${id}`, { method: 'DELETE' }); toast('Deleted.'); load(); };
  const clear = async () => {
    if (!confirm(`Clear ALL ${rows?.length ?? 0} saved backtests and batch results permanently? Your saved strategies are kept.`)) return;
    try { const r = await api<{ deleted: number }>('/api/backtests', { method: 'DELETE' }); toast(`Cleared ${r.deleted} saved backtests.`); } catch (e: any) { toast(e.message, 'error'); }
    load();
  };
  if (rows == null) return <Skeleton h={200} />;
  return (
    <Card><div className="p-4 lg:pl-[22px] lg:pr-[56px] grid gap-4">
      <Banner kind="info">Runs on synthetic demo data are never listed here.</Banner>
      {rows.length > 0 && <div className="flex justify-end"><Button variant="danger" onClick={clear}>Clear all saved research</Button></div>}
      {rows.length === 0 ? <Empty icon="saved" text="Nothing saved yet. Every completed backtest appears here." action={<Link href="/new/"><Button variant="primary">New backtest</Button></Link>} /> :
        <DataTable caption="Saved backtests" rows={rows} initialSort={{ key: 'created_at', desc: true }} rowKey={r => r.id}
          cols={[{ key: 'name', label: 'Strategy' }, { key: 'instrument', label: 'Instrument' }, { key: 'created_at', label: 'Created', render: r => dateOnly(r.created_at) },
            { key: 'status', label: 'Status', render: r => <Chip>{r.status}</Chip> },
            { key: 'id', label: '', render: r => <span className="flex gap-2">{r.status === 'done' && <Link className="text-primary underline" href={`/results/?id=${r.id}`}>Open</Link>}<button className="text-loss underline" onClick={() => del(r.id)}>Delete</button></span> }]} />}
    </div></Card>
  );
}
