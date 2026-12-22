'use client';
import {TrackButton} from '@/components/Tracker';
import {useApp} from '@/lib/state';
import {supported} from '@/lib/signals';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Banner, Empty, Skeleton } from '@/components/ui';
import { ResultsView } from '@/components/results/ResultsView';
import { api } from '@/lib/api';
import type { Result } from '@/lib/types';

function Inner() {
  const {setStrategy,setAsset,setData,setEvaluation}=useApp();
  const params = useSearchParams(); const id = params.get('id'); const batch = params.get('batch');
  const [res, setRes] = useState<Result | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setRes(null); setErr(null);
    let current=true;
    (async () => {
      try {
        let rid = id;
        if (!rid) { const list = await api<any[]>('/api/backtests'); rid = list.find((item:any)=>item.status==='done')?.id; if (!current) return; if (!rid) { setErr('empty'); return; } }
        const data=await api<Result>(`/api/backtests/${rid}/results`);
        if(current)setRes(data);
      } catch (e: any) { if(current)setErr(e.message); }
    })();
    return ()=>{current=false};
  }, [id]);
  if (err === 'empty') return <Empty icon="results" text="No results yet. Run a backtest to see results here." action={<Link className="text-primary underline" href="/new/">New backtest</Link>} />;
  if (err) return <Banner kind="error" title="Could not load results">{err} <Link className="underline" href="/saved/">Return to run history</Link></Banner>;
  if (!res) return <div className="grid grid-cols-1 gap-3"><Skeleton h={49} /><Skeleton h={320} /></div>;
  return <div className="grid grid-cols-1 gap-3">
    <section className="studio-card border border-line rounded-card bg-surface p-4 lg:p-6 grid grid-cols-1 gap-3"><header><h2 className="text-section font-semibold">{res.strategy.instrument} · {res.strategy.name}</h2></header>
    {params.get("library")&&<Link className="text-primary underline" href="/library/">Back to library</Link>}
    {batch && <div><Link className="text-primary underline" href={`/batch/?id=${batch}`}>← Back to batch results</Link></div>}
    <nav aria-label="Run actions" className="flex flex-wrap items-center gap-x-4 gap-y-3 [&>div]:w-full [&>div]:max-w-[640px] text-primary text-base13 [&>a]:underline">
      <TrackButton id={res.id} scan={params.get("scan")||""} canTrack={res.strategy.timeframe==="1d"&&supported(res.strategy)}/>
      {params.get('compare')&&<Link href={'/compare/?ids='+encodeURIComponent(params.get('compare')!)+(params.has('library')?'&library=1':'')+(params.get('scan')?'&scan='+encodeURIComponent(params.get('scan')!):'')}>Back to comparison</Link>}
      {params.get('scan')&&<Link href={'/universe/?run='+encodeURIComponent(params.get('scan')!)}>Back to scan</Link>}
      <Link href="/saved/">Run history</Link>
      <Link href={'/compare/?ids='+encodeURIComponent(res.id)+(params.get("scan")?"&scan="+encodeURIComponent(params.get("scan")!):"")}>Compare this run</Link>
      <Link href="/builder/" onClick={()=>{setAsset(null);setStrategy(res.strategy)}}>Edit strategy</Link>
      <Link href="/new/#configure" onClick={()=>{setAsset(null);setStrategy(res.strategy);if(res.request){setData(res.request.data);setEvaluation({mode:res.evaluation.mode,...res.request.evaluation})}}}>Edit and rerun</Link>
    </nav></section>
    <ResultsView key={res.id} result={res} />
  </div>;
}
export default function Page() { return <Suspense fallback={<Skeleton h={320} />}><Inner /></Suspense>; }
