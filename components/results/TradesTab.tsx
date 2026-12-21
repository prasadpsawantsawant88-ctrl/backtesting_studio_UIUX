'use client';
import { useMemo, useState } from 'react';
import { Chip, Section, Button } from '../ui';
import { DataTable, type Col } from '../DataTable';
import { downloadUrl } from '@/lib/api';
import { duration, inr, inrSigned, intFmt, ret, signClass } from '@/lib/format';
import { EXIT_LABELS, isOpen } from '@/lib/analytics';
import type { Result, Run, Trade } from '@/lib/types';

type F = 'all' | 'winners' | 'losers' | 'long' | 'short' | 'open';
export function TradesTab({ result, run }: { result: Result; run: Run }) {
  const [f, setF] = useState<F>('all');
  const rows = useMemo(() => run.trades.filter(t => ({ all: true, winners: t.NetPnL > 0, losers: t.NetPnL < 0, long: t.Side === 'Long', short: t.Side === 'Short', open: isOpen(t) })[f]), [run, f]);
  const [table,setTable]=useState(false);
  const [order,setOrder]=useState('latest');
  const sorted=[...rows].sort((a,b)=>order==='latest'?b.EntryTime.localeCompare(a.EntryTime):order==='best'?b.NetPnL-a.NetPnL:a.NetPnL-b.NetPnL);
  const net=rows.reduce((sum,t)=>sum+t.NetPnL,0);
  const open = run.trades.filter(isOpen).length;
  const px = (x: number | null) => (x == null ? 'n/a' : x.toFixed(2));
  const cols: Col<Trade>[] = [
    { key: 'TradeNo', label: '#', align: 'right' },
    { key: 'EntryTime', label: 'Entry', render: t => t.EntryTime.slice(0, 16).replace(' 00:00', '') }, { key: 'ExitTime', label: 'Exit', render: t => t.ExitTime?.slice(0, 16).replace(' 00:00', '') },
    { key: 'Side', label: 'Side', render: t => <span>{t.Side === 'Long' ? '▲ Long' : '▽ Short'}</span> },
    { key: 'EntryPrice', label: 'Entry price', align: 'right', render: t => px(t.EntryPrice) }, { key: 'ExitPrice', label: 'Exit price', align: 'right', render: t => px(t.ExitPrice) },
    { key: 'Size', label: 'Qty', align: 'right', render: t => intFmt(Math.abs(t.Size)), sortValue: t => Math.abs(t.Size) },
    { key: 'PositionValue', label: 'Position value', align: 'right', render: t => inr(t.PositionValue) },
    { key: 'GrossPnL', label: 'Gross P&L', align: 'right', render: t => inr(t.GrossPnL, 2), tip: 'Before commission, after slippage (slippage is inside the fill prices).' },
    { key: 'Fees', label: 'Fees', align: 'right', render: t => inr(t.Fees, 2) }, { key: 'SlippageCost', label: 'Slippage', align: 'right', render: t => inr(t.SlippageCost, 2), tip: 'Estimated cost of slippage; already included in the fill prices.' },
    { key: 'NetPnL', label: 'Net P&L', align: 'right', render: t => <span className={signClass(t.NetPnL)}>{inrSigned(t.NetPnL, 2)}</span> },
    { key: 'ReturnPct', label: 'Return', align: 'right', render: t => <span className={signClass(t.ReturnPct)}>{ret(t.ReturnPct)}</span> },
    { key: 'Duration', label: 'Duration', align: 'right', render: t => duration(t.Duration) },
    { key: 'EntryWhy', label: 'Why entered', render: t => <span title={t.EntryWhy} className="inline-block max-w-[360px] truncate align-middle">{t.EntryWhy || 'n/a'}</span> },
    { key: 'ExitSignal', label: 'Exit type', render: t => EXIT_LABELS[t.ExitSignal] ?? t.ExitSignal },
    { key: 'ExitWhy', label: 'Why exited', render: t => <span title={t.ExitWhy} className="inline-block max-w-[360px] truncate align-middle">{t.ExitWhy || 'n/a'}</span> },
    { key: 'SL', label: 'Stop-loss', align: 'right', render: t => px(t.SL) }, { key: 'TP', label: 'Take-profit', align: 'right', render: t => px(t.TP) },
    { key: 'Status', label: 'Status', render: t => (isOpen(t) ? <span className="inline-flex h-[22px] items-center px-2 rounded-pill border border-yellow text-warn text-chip">Open</span> : 'Closed') },
  ];
  return (
    <div className="px-4 lg:pl-[50px] lg:pr-[22px] py-6">
      <div className="flex flex-wrap items-center gap-2 mb-3"><Section title="Trade history" />
        <div className="flex flex-wrap gap-[7px]" role="group" aria-label="Filter trades">
          {([['all', 'All'], ['winners', 'Winners'], ['losers', 'Losers'], ['long', 'Long'], ['short', 'Short'], ['open', 'Open']] as [F, string][]).map(([k, l]) => <Chip key={k} active={f === k} onClick={() => setF(k)}>{l}</Chip>)}
        </div>
        <span className="flex-1" />
        <a href={downloadUrl(result.id, 'csv', run.label, 'trades')}><Button>All CSV</Button></a>
        <a href={downloadUrl(result.id, 'xlsx', run.label)}><Button>All XLSX</Button></a>
      </div>
      <div className="flex flex-wrap gap-3 items-center mb-4 text-base13">
        <span aria-live="polite">{rows.length} of {run.trades.length} trades · Net P&L <strong className={signClass(net)}>{inrSigned(net,2)}</strong></span>
        <Chip active={!table} onClick={()=>setTable(false)}>Trade details</Chip>
        <Chip active={table} onClick={()=>setTable(true)}>Full table</Chip>
        {!table&&<select className="bg-surface border border-line p-2" aria-label="Sort trades" value={order} onChange={e=>setOrder(e.target.value)}>
          <option value="latest">Newest first</option><option value="best">Highest P&L</option><option value="worst">Lowest P&L</option>
        </select>}
      </div>
      {!table?<div className="text-base13">
        {!rows.length&&<p>{run.trades.length?'No trades match this filter.':'No trades in this window.'}</p>}
        {sorted.map(t=><details className="border-t border-line py-3" key={t.TradeNo}>
          <summary className="cursor-pointer"><span className="inline-flex flex-wrap gap-x-5 gap-y-1">
            <strong>#{t.TradeNo} · {t.Side}</strong>
            <span>{t.EntryTime.slice(0,10)} → {isOpen(t)?'Open':t.ExitTime?.slice(0,10)}</span>
            <strong className={signClass(t.NetPnL)}>{inrSigned(t.NetPnL,2)} · {ret(t.ReturnPct)}</strong>
            <span>{isOpen(t)?'Marked at last close':EXIT_LABELS[t.ExitSignal]??t.ExitSignal}</span>
          </span></summary>
          <div className="mt-3 p-3 bg-canvas grid gap-2">
            <p><strong>Entry · {intFmt(Math.abs(t.Size))} × {inr(t.EntryPrice,2)}</strong></p>
            <p>{t.EntryWhy||t.EntrySignal}</p>
            <p><strong>{isOpen(t)?'Last mark':'Exit'} · {inr(t.ExitPrice,2)} · {duration(t.Duration)}</strong></p>
            <p>{t.ExitWhy||t.ExitSignal}</p>
            <p className="text-muted">Gross P&L {inrSigned(t.GrossPnL,2)} · Fees {inr(t.Fees,2)} · Slippage of {inr(t.SlippageCost,2)} included in fill prices</p>
          </div>
        </details>)}
      </div>:<DataTable caption="Trade log" rows={rows} cols={cols} dense initialSort={{ key: 'TradeNo' }} rowKey={t => t.TradeNo}
        empty={run.trades.length ? 'No trades match this filter.' : 'No trades in this window. No signal fired.'}
        footnote={<>Each trade used the strategy parameters shown on the Strategy definition tab. {open > 0 ? `${open} open position${open > 1 ? 's were' : ' was'} marked to the last close and closed by the engine at the end of the window; ${open > 1 ? 'they are' : 'it is'} tagged Open. ` : ''}Slippage is included in the fill prices; the Slippage column shows its estimated cost.</>} />
      }
    </div>
  );
}
