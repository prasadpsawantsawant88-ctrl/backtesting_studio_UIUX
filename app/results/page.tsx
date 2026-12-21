'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Banner, Empty, Skeleton } from '@/components/ui';
import { ResultsView } from '@/components/results/ResultsView';
import { api } from '@/lib/api';
import type { Result } from '@/lib/types';

function Inner() {
  const params = useSearchParams(); const id = params.get('id'); const batch = params.get('batch');
  const [res, setRes] = useState<Result | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setRes(null); setErr(null);
    (async () => {
      try {
        let rid = id;
        if (!rid) { const list = await api<any[]>('/api/backtests'); rid = list[0]?.id; if (!rid) { setErr('empty'); return; } }
        setRes(await api<Result>(`/api/backtests/${rid}/results`));
      } catch (e: any) { setErr(e.message); }
    })();
  }, [id]);
  if (err === 'empty') return <Empty icon="chart" text="No results yet. Run a backtest to see results here." action={<Link className="text-primary underline" href="/new/">New backtest</Link>} />;
  if (err) return <Banner kind="error" title="Could not load results">{err}</Banner>;
  if (!res) return <div className="grid grid-cols-1 gap-3"><Skeleton h={49} /><Skeleton h={320} /></div>;
  return <div className="grid grid-cols-1 gap-3">
    {batch && <div><Link className="text-primary underline" href={`/batch/?id=${batch}`}>← Back to batch results</Link></div>}
    <ResultsView result={res} />
  </div>;
}
export default function Page() { return <Suspense fallback={<Skeleton h={320} />}><Inner /></Suspense>; }
