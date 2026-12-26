'use client';
import {WorkspaceTools} from "@/components/LocalWorkspace";
import { useEffect, useState } from 'react';
import { Button, Card, Chip, Field, Input, Section, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';

export default function Settings() {
  const { themePref, setThemePref, toast } = useApp();
  const [s, setS] = useState<any>(null); const [watch, setWatch] = useState<string[]>([]); const [sym, setSym] = useState('');
  useEffect(() => { api('/api/settings').then(setS).catch(() => {}); api('/api/watchlist').then(setWatch).catch(() => {}); }, []);
  const add = async () => { if (!sym.trim()) return; try { setWatch(await api(`/api/watchlist/${encodeURIComponent(sym.trim())}`, { method: 'POST' })); setSym(''); } catch (e: any) { toast(e.message, 'error'); } };
  const remove = async (x: string) => setWatch(await api(`/api/watchlist/${encodeURIComponent(x)}`, { method: 'DELETE' }));
  return (
    <Card><div className="p-4 lg:p-6 grid grid-cols-1 gap-6 max-w-[860px] [overflow-wrap:anywhere]">
      <WorkspaceTools />
      <div><Section title="Appearance" /><Field label="Theme"><Select value={themePref} onChange={e => setThemePref(e.target.value as any)}><option value="system">Match system</option><option value="light">Light</option><option value="dark">Dark</option></Select></Field></div>
      <div><Section title="Data sources" />
        {s && <ul className="grid gap-2">
          <li><strong>yfinance</strong>: free Yahoo Finance data. Convenient for research, not an execution-grade feed; availability, adjustments and history can change.</li>
          <li><strong>csv</strong>: your own files placed in <code className="font-mono text-code">data/manual_csv/SYMBOL.csv</code> with Date, Open, High, Low, Close, Volume columns.</li>
          <li><strong>synthetic_demo</strong>: random prices for testing the interface only. Preview history is saved locally.</li></ul>}
        <p className="text-chip text-muted mt-2">Supported bar sizes: {s?.intervals?.join(', ') ?? '…'}. Intraday history from free sources is short and annualised ratios on intraday bars need care.</p></div>
      <div><Section title="Versions" />{s ? <p className="num text-body">backtesting.py {s['backtesting.py']} · strategy schema {s.schema_version} · live trading: {s.live_trading ? 'on' : 'not available'}</p> : null}</div>
      <div><Section title="Watchlist" />
        <div className="flex gap-2 items-end"><Field label="Add symbol" className="w-[240px]"><Input value={sym} onChange={e => setSym(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} /></Field><Button onClick={add}>Add</Button></div>
        <div className="flex gap-2 flex-wrap mt-3">{watch.length === 0 ? <span className="text-muted">Empty.</span> : watch.map(w => <Chip key={w}>{w}<button className="ml-1" aria-label={`Remove ${w}`} onClick={() => remove(w)}>×</button></Chip>)}</div></div>
    </div></Card>
  );
}
