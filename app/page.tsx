'use client';
import {Tracker} from '@/components/Tracker';
import {readDraft,type Draft} from '@/lib/draft';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Banner, Button, Card, Chip, Empty, Hairline, Section, Skeleton, Split } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import { dateOnly } from '@/lib/format';

export default function Dashboard() {
  const { ready, setStrategy, setAsset } = useApp();
  const [draft,setDraft]=useState<Draft|null>(null);
  useEffect(()=>{setDraft(readDraft())},[]);
  const [runs, setRuns] = useState<any[] | null>(null); const [watch, setWatch] = useState<string[]>([]);
  useEffect(() => { api('/api/backtests').then(setRuns).catch(() => setRuns([])); api('/api/watchlist').then(setWatch).catch(() => {}); }, []);
  return (
    <Card>
      <Tracker />
      <Split
        left={<>
          <Section title="Recent backtests" right={<Link href="/saved/" className="text-base13 text-primary underline">Run history</Link>} />
          {runs == null ? <Skeleton h={120} /> : runs.length === 0 ? <Empty icon="results" text="No backtests yet. Run your first one to see results here." action={<Link href="/new/"><Button variant="primary">New backtest</Button></Link>} /> :
            <ul className="divide-y divide-line border-y border-line">{runs.slice(0, 8).map(r => (
              <li key={r.id} className="flex items-center gap-3 h-[40px]"><span className="font-semibold truncate">{r.name}</span><span className="text-muted truncate">{r.instrument}</span><span className="flex-1" />
                {r.status !== 'done' && <Chip>{r.status}</Chip>}<span className="text-chip text-muted">{dateOnly(r.created_at)}</span>
                {r.status === 'done' && <Link className="text-primary underline text-base13" href={`/results/?id=${r.id}`}>Open</Link>}</li>))}</ul>}
        </>}
        right={<>
          <Section title="Start" />
          <div className="grid gap-2">
            <Link href="/new/" className="border border-line rounded-pill p-3 hover:border-tab-line"><strong>New backtest</strong><div className="text-muted text-base13">Choose an asset, a strategy and a period, then run a historical simulation.</div></Link>
            <Link href="/builder/" className="border border-line rounded-pill p-3 hover:border-tab-line"><strong>Strategy builder</strong><div className="text-muted text-base13">Combine indicators and conditions without writing code.</div></Link>
            <Link href="/library/" className="border border-line rounded-pill p-3 hover:border-tab-line"><strong>Strategy library</strong><div className="text-muted text-base13">Textbook presets to use as a template.</div></Link>
          </div>
          {watch.length > 0 && <><h3 className="text-section font-semibold mt-6 mb-2">Watchlist</h3><div className="flex gap-2 flex-wrap">{watch.map(w => <Link key={w} className="text-primary underline" href="/new/#strategy" onClick={()=>{setAsset(null);setStrategy(s=>({...s,instrument:w}))}}>{w}</Link>)}</div></>}
        </>} />
      <Hairline />
      <div className="p-4 lg:pl-[51px] lg:pr-[22px]">
        <Banner kind="info">Backtesting Studio is for research only. It never connects to a broker or places orders, and a historical simulation is not a forecast.</Banner>
        {ready && draft && <p className="text-base13 text-muted mt-3">{draft.pending?'Submitted run':'Work in progress'} · {draft.multi?draft.picked.length+' strategies':draft.strategy.name} {draft.strategy.instrument&&'on '+draft.strategy.instrument} · <Link href="/new/#resume" className="text-primary underline">Continue</Link> · <Link href="/new/" className="text-primary underline">Start fresh</Link></p>}
      </div>
    </Card>
  );
}
