'use client';
import {MarketHistory} from "@/components/MarketHistory";
import {Tracker} from '@/components/Tracker';
import {readDraft,type Draft} from '@/lib/draft';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Banner, Button, Card, Chip, Empty, Hairline, Section, Skeleton, Split } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import { dateOnly } from '@/lib/format';

export default function Dashboard() {
  const [local, setLocal] = useState(false);
  useEffect(() => {
    if (location.hostname === '127.0.0.1' && location.port === '8432') {
      fetch('/local-status').then(r => r.json()).then(s => setLocal(s.app === 'studio-local')).catch(() => {});
    }
  }, []);
  const { ready, setStrategy, setAsset } = useApp();
  const [draft,setDraft]=useState<Draft|null>(null);
  useEffect(()=>{setDraft(readDraft())},[]);
  const [scans,setScans]=useState<any[]>([]);
  const [runs, setRuns] = useState<any[] | null>(null); const [watch, setWatch] = useState<string[]>([]);
  useEffect(() => { api('/api/universe/runs').then(setScans).catch(()=>{}); api('/api/backtests').then(setRuns).catch(() => setRuns([])); api('/api/watchlist').then(setWatch).catch(() => {}); }, []);
  return (
    <Card>
      {local && <div className="px-4 lg:px-6 pt-5 pb-2">
        <MarketHistory />
        <a className="font-semibold underline" href="/review/">Review a historical CSV with Python</a>
        <p className="text-muted text-base13 mt-1">Your file stays on this PC. The dashboard below uses sample prices.</p>
      </div>}
      <Tracker />
      <h2 className="px-4 lg:px-6 pt-5 text-section font-semibold">Research activity</h2>
      <Split
        left={<>
          <Section title="Recent backtests" right={<Link href="/saved/" className="text-base13 text-primary underline">Run history</Link>} />
          {runs == null ? <Skeleton h={120} /> : runs.length === 0 ? <Empty icon="results" text="No backtests yet. Run your first one to see results here." action={<Link href="/new/"><Button variant="primary">New backtest</Button></Link>} /> :
            <ul className="divide-y divide-line border-y border-line">{runs.slice(0, 8).map(r => (
              <li key={r.id} className="flex items-center gap-x-3 sm:h-[40px] max-sm:flex-wrap max-sm:py-1"><span className="font-semibold sm:truncate max-sm:w-full max-sm:pt-1 break-words">{r.name}</span><span className="text-muted sm:truncate max-sm:break-all">{r.instrument}</span><span className="flex-1" />
                {r.status !== 'done' && <Chip>{r.status}</Chip>}<span className="text-chip text-muted">{dateOnly(r.created_at)}</span>
                {r.status === 'done' && <Link className="text-primary underline text-base13 max-sm:inline-flex max-sm:items-center max-sm:justify-end max-sm:min-h-11 max-sm:min-w-11" href={`/results/?id=${r.id}`} aria-label={`Open ${r.name} ${r.instrument}`}>Open</Link>}</li>))}</ul>}
        </>}
        right={<>
          <Section title="Recent scans" right={<Link className="text-primary underline" href="/universe/">All scans</Link>} />
          {!scans.length&&<p className="text-muted">No scans yet. <Link className="text-primary underline" href="/universe/">Run a Top 100 scan</Link> to find entry signals.</p>}
          {scans.slice(0,4).map(s=><Link key={s.id} href={'/universe/?run='+s.id} className="flex gap-2 flex-wrap py-2 border-b border-line text-primary"><span>{new Date(s.created_at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</span><span className="ml-auto">{s.counts.active_found} matches →</span></Link>)}
          <div className="flex gap-3 flex-wrap mt-4 text-primary underline"><Link href="/new/">New backtest</Link><Link href="/builder/">Strategy builder</Link><Link href="/library/">Strategy library</Link></div>
          {watch.length > 0 && <><h3 className="text-section font-semibold mt-6 mb-2">Watchlist</h3><div className="flex gap-2 flex-wrap">{watch.map(w => <Link key={w} className="text-primary underline" href="/new/#strategy" onClick={()=>{setAsset(null);setStrategy(s=>({...s,instrument:w}))}}>{w}</Link>)}</div></>}
        </>} />
      <Hairline />
      <div className="p-4 lg:px-6">
        <Banner kind="info">Backtesting Studio is for research only. It never connects to a broker or places orders, and a historical simulation is not a forecast.</Banner>
        {ready && draft && <p className="text-base13 text-muted mt-3">{draft.pending?'Submitted run':'Work in progress'} · {draft.multi?draft.picked.length+' strategies':draft.strategy.name} {draft.strategy.instrument&&'on '+draft.strategy.instrument} · <Link href="/new/#resume" className="text-primary underline">Continue</Link> · <Link href="/new/" className="text-primary underline">Start fresh</Link></p>}
      </div>
    </Card>
  );
}
