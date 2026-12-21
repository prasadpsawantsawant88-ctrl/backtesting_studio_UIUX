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
  const open = run.trades.filter(isOpen).length;
  const px = (x: number | null) => (x == null ? 'n/a' : x.toFixed(2));
  const cols: Col<Trade>[] = [
    { key: 'TradeNo', label: '#', align: 'right' },
    { key: 'EntryTime', label: 'Entry', render: t => t.EntryTime.slice(0, 16).replace(' 00:00', '') }, { key: 'ExitTime', label: 'Exit', render: t => t.ExitTime.slice(0, 16).replace(' 00:00', '') },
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
      <div className="flex flex-wrap items-center gap-2 mb-3"><Section title="Trade log" />
        <div className="flex flex-wrap gap-[7px]" role="group" aria-label="Filter trades">
          {([['all', 'All'], ['winners', 'Winners'], ['losers', 'Losers'], ['long', 'Long'], ['short', 'Short'], ['open', 'Open']] as [F, string][]).map(([k, l]) => <Chip key={k} active={f === k} onClick={() => setF(k)}>{l}</Chip>)}
        </div>
        <span className="flex-1" />
        <a href={downloadUrl(result.id, 'csv', run.label, 'trades')}><Button>CSV</Button></a>
        <a href={downloadUrl(result.id, 'xlsx', run.label)}><Button>XLSX</Button></a>
      </div>
      <DataTable caption="Trade log" rows={rows} cols={cols} dense initialSort={{ key: 'TradeNo' }} rowKey={t => t.TradeNo}
        empty={run.trades.length ? 'No trades match this filter.' : 'No trades in this window. No signal fired.'}
        footnote={<>Each trade used the strategy parameters shown on the Strategy definition tab. {open > 0 ? `${open} open position${open > 1 ? 's were' : ' was'} marked to the last close and closed by the engine at the end of the window; ${open > 1 ? 'they are' : 'it is'} tagged Open. ` : ''}Slippage is included in the fill prices; the Slippage column shows its estimated cost.</>} />
    </div>
  );
}
