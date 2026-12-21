'use client';
// Price chart with candlesticks (or line / OHLC bars), indicator overlays and sub-panels, volume, and every buy and sell
// drawn at the exact fill bar and fill price. Reads the stored run only; nothing is recomputed here.
import { useMemo, useState } from 'react';
import { ChartFrame, Plot, lineTrace, useTokens } from './Plot';
import { Banner, Button, Chip, Input, LegendChip, Select } from './ui';
import { Icon } from './Icons';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';
import { EXIT_LABELS, isOpen } from '@/lib/analytics';
import { inr, inrSigned } from '@/lib/format';
import type { Trade } from '@/lib/types';

export interface PriceRun {
  price: { date: string; open: number; high: number; low: number; close: number; volume: number }[];
  trades: Trade[];
  explain?: Record<string, { entry: Reason; exit: Reason }>;
  overlays?: { name: string; label: string; y: (number | null)[]; marker?: string }[];
  panels?: { title: string; levels: number[]; series: { name: string; label: string; y: (number | null)[] }[] }[];
}
export interface Reason { summary: string; signal_date: string | null; fill_date: string; fill_price: number; logic: string | null; kind?: string; items: { text: string; values: string; met: boolean; worked?: { text: string; ok: boolean | null }[] }[] }
const wrap = (txt: string, n = 62) => txt.replace(new RegExp(`(.{1,${n}})(\\s+|$)`, 'g'), '$1<br>').replace(/<br>$/, '');
const key = (s: string) => (s.endsWith(' 00:00:00') ? s.slice(0, 10) : s);
type Kind = 'candles' | 'ohlc' | 'line';

export interface IndicatorSource { instrument: string; benchmark?: string | null; timeframe: string; data: Record<string, any>; start: string; end: string }
type Extra = { label: string; name: string; overlay: boolean; marker?: string | null; y: (number | null)[] };

export function PriceChart({ run, height = 420, source }: { run: PriceRun; height?: number; source?: IndicatorSource }) {
  const t = useTokens();
  const { catalog, catalogMap } = useApp();
  const [extras, setExtras] = useState<Extra[]>([]);
  const [pick, setPick] = useState('sma'); const [pickParams, setPickParams] = useState<Record<string, number>>({});
  const [adding, setAdding] = useState(false); const [addError, setAddError] = useState<string | null>(null);
  const spec = catalogMap[pick];
  const bars = run.price.length;
  const [kind, setKind] = useState<Kind>(bars <= 2500 ? 'candles' : 'line');
  const hasVolume = run.price.some(p => p.volume > 0);
  const [vol, setVol] = useState(hasVolume);
  const [signals, setSignals] = useState(true);
  const [marks, setMarks] = useState(true); const [links, setLinks] = useState(true); const [labels, setLabels] = useState(false);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [jump, setJump] = useState<number | null>(null);

  const x = useMemo(() => run.price.map(p => key(p.date)), [run.price]);
  const intraday = x.length > 0 && x.some(d => d.length > 10);
  const palette = [t.blue, t.plum, t.yellow, t.sage, t.coral, t.ink].map(c => c || '#888');
  const overlays = useMemo(() => [...(run.overlays ?? []), ...extras.filter(e => e.overlay)], [run.overlays, extras]);
  const panels = useMemo(() => [...(run.panels ?? []), ...extras.filter(e => !e.overlay).map(e => ({ title: e.label, levels: [] as number[], series: [{ name: e.name, label: e.label, y: e.y }] }))].slice(0, 5), [run.panels, extras]);
  const addIndicator = async () => {
    if (!source) return;
    setAdding(true); setAddError(null);
    try {
      const r = await api('/api/indicators/series', { method: 'POST', body: { ...source, indicator: { name: pick, params: { ...(spec?.params ?? {}), ...pickParams } } } });
      const byDate = new Map<string, number | null>(r.x.map((d: string, i: number) => [key(d), r.y[i]]));
      if (extras.some(e => e.label === r.label)) { setAddError(`${r.label} is already on the chart.`); return; }
      setExtras(e => [...e, { label: r.label, name: r.name, overlay: r.overlay, marker: r.marker, y: x.map(k => byDate.get(k) ?? null) }]);
    } catch (e: any) { setAddError(e.message); } finally { setAdding(false); }
  };

  const { data, layout, totalHeight } = useMemo(() => {
    if (!t.grid) return { data: [], layout: {}, totalHeight: height };
    const traces: any[] = [];
    const p = run.price;
    if (kind === 'line') traces.push({ ...lineTrace(x, p.map(r => r.close), t['teal-line'], { name: 'Close', hover: '%{y:,.2f}' }), xaxis: 'x', yaxis: 'y' });
    else traces.push({ type: kind === 'candles' ? 'candlestick' : 'ohlc', x, open: p.map(r => r.open), high: p.map(r => r.high), low: p.map(r => r.low), close: p.map(r => r.close),
      increasing: { line: { color: t.gain, width: 1 }, fillcolor: t.gain }, decreasing: { line: { color: t.loss, width: 1 }, fillcolor: t.loss }, name: 'Price', whiskerwidth: 0.4 });
    overlays.forEach((o, i) => {
      if (o.marker) {   // candlestick pattern: a marker beside every candle where the pattern completed
        const bull = o.marker === 'bullish', bear = o.marker === 'bearish';
        const idx = o.y.map((v, j) => (v != null && v > 0 ? j : -1)).filter(j => j >= 0);
        const pad = (j: number) => (p[j].high - p[j].low || p[j].close * 0.01) * 0.35;
        traces.push({ type: 'scatter', mode: 'markers', x: idx.map(j => x[j]), y: idx.map(j => (bear ? p[j].high + pad(j) : p[j].low - pad(j))), name: o.label, xaxis: 'x', yaxis: 'y',
          marker: { symbol: bull ? 'triangle-up' : bear ? 'triangle-down' : 'diamond', size: 7, color: bull ? t.gain : bear ? t.loss : palette[i % palette.length], line: { color: '#fff', width: 0.6 } },
          text: idx.map(j => `${o.label}<br>${x[j]}`), hovertemplate: '%{text}<extra></extra>', visible: off['o' + i] ? 'legendonly' : true });
        return;
      }
      traces.push({ ...lineTrace(x, o.y, palette[i % palette.length], { width: 1.4, name: o.label, hover: `${o.label} %{y:,.2f}`, dash: o.name === 'supertrend' ? 'dot' : undefined, hidden: off['o' + i] }) });
    });

    if (links) {
      for (const [win, color] of [[true, t.gain], [false, t.loss]] as [boolean, string][]) {
        const ts = run.trades.filter(tr => (tr.NetPnL > 0) === win);
        if (!ts.length) continue;
        const xs: (string | null)[] = [], ys: (number | null)[] = [];
        ts.forEach(tr => { xs.push(key(tr.EntryTime), key(tr.ExitTime), null); ys.push(tr.EntryPrice, tr.ExitPrice, null); });
        traces.push({ type: 'scatter', mode: 'lines', x: xs, y: ys, line: { color, width: 1.4, dash: 'dot' }, name: win ? 'Winning trade' : 'Losing trade', hoverinfo: 'skip', connectgaps: false });
      }
    }
    if (marks) {
      const detail = (tr: Trade, what: string, date: string, price: number) => {
        const ex = run.explain?.[String(tr.TradeNo)]; const isEntry = what.startsWith('Buy') || what.startsWith('Sell short');
        const why = isEntry ? ex?.entry.summary : ex?.exit.summary;
        return `<b>${what}</b> · trade #${tr.TradeNo}<br>${date} · ${Math.abs(tr.Size)} shares at ${price.toFixed(2)}<br>` +
          (isEntry ? '' : `${EXIT_LABELS[tr.ExitSignal] ?? tr.ExitSignal} · net P&L ${inrSigned(tr.NetPnL, 2)} (${tr.ReturnPct.toFixed(2)}%)<br>`) + (why ? `<br><i>Why:</i> ${wrap(why)}` : '');
      };
      const mk = (ts: Trade[], entry: boolean, long: boolean) => {
        if (!ts.length) return null;
        const act = entry ? (long ? 'Buy' : 'Sell short') : (long ? 'Sell' : 'Buy to cover');
        const up = (entry && long) || (!entry && !long);
        const color = up ? t.gain : t.loss;
        return {
          type: 'scatter', mode: labels ? 'markers+text' : 'markers', name: act,
          x: ts.map(tr => key(entry ? tr.EntryTime : tr.ExitTime)), y: ts.map(tr => (entry ? tr.EntryPrice : tr.ExitPrice)),
          text: ts.map(tr => `${up ? 'B' : 'S'}${tr.TradeNo}`), textposition: up ? 'bottom center' : 'top center', textfont: { size: 10, color: t.text },
          marker: { symbol: ts.map(tr => (!entry && isOpen(tr) ? 'diamond-open' : (long ? (up ? 'triangle-up' : 'triangle-down') : (up ? 'triangle-up-open' : 'triangle-down-open')))), size: 13, color, line: { width: 1.5, color: long ? '#ffffff' : color } },
          customdata: ts.map(tr => detail(tr, !entry && isOpen(tr) ? 'Open at end of test (marked to last close)' : act, key(entry ? tr.EntryTime : tr.ExitTime), entry ? tr.EntryPrice : tr.ExitPrice)),
          hovertemplate: '%{customdata}<extra></extra>',
        };
      };
      const L = run.trades.filter(tr => tr.Side === 'Long'), S = run.trades.filter(tr => tr.Side === 'Short');
      [mk(L, true, true), mk(L, false, true), mk(S, true, false), mk(S, false, false)].forEach(m => m && traces.push(m));
    }

    if (signals && run.explain) {
      const closeAt = new Map(x.map((k, i) => [k, run.price[i].close]));
      for (const [which, color, sym] of [['entry', t.blue, 'circle-open'], ['exit', t.coral, 'x-thin-open']] as const) {
        const rows = run.trades.map(tr => ({ tr, r: run.explain?.[String(tr.TradeNo)]?.[which] })).filter(o => o.r?.signal_date && closeAt.has(key(o.r.signal_date)));
        if (!rows.length) continue;
        traces.push({ type: 'scatter', mode: 'markers', name: which === 'entry' ? 'Entry signal' : 'Exit signal', x: rows.map(o => key(o.r!.signal_date!)), y: rows.map(o => closeAt.get(key(o.r!.signal_date!))),
          marker: { symbol: sym, size: 10, color, line: { width: 2, color } },
          customdata: rows.map(o => `<b>${which === 'entry' ? 'Entry' : 'Exit'} signal</b> · trade #${o.tr.TradeNo}<br>Rule fired at this bar's close; the order filled at the next open.<br><br>${wrap(o.r!.summary)}`), hovertemplate: '%{customdata}<extra></extra>' });
      }
    }
    // vertical layout: price on top, then volume, then indicator panels
    const extras: { id: string; h: number }[] = [];
    if (vol && hasVolume) extras.push({ id: 'vol', h: 0.12 });
    panels.forEach((_, i) => extras.push({ id: 'p' + i, h: 0.17 }));
    const gap = 0.025; const used = extras.reduce((a, e) => a + e.h + gap, 0);
    const lay: Record<string, any> = { hovermode: 'closest', dragmode: 'pan', showlegend: false };
    const dom = (a: number, b: number) => [Math.max(0, a), Math.min(1, b)];
    lay.yaxis = { domain: dom(used, 1), tickformat: ',.2f', fixedrange: false };
    let cursor = used - gap; let axisNo = 2;
    const axisFor: Record<string, string> = {};
    extras.forEach(e => {
      const top = cursor, bottom = cursor - e.h; cursor = bottom - gap;
      lay['yaxis' + axisNo] = { domain: dom(bottom, top), anchor: 'x', gridcolor: t.grid, tickfont: { size: 9, color: t['text-body'] }, zeroline: false, automargin: true };
      axisFor[e.id] = 'y' + axisNo; axisNo++;
    });
    const lastAxis = extras.length ? axisFor[extras[extras.length - 1].id] : 'y';
    lay.xaxis = { rangeslider: { visible: false }, anchor: lastAxis, ...(intraday ? { type: 'category', nticks: 8 } : { rangebreaks: [{ bounds: ['sat', 'mon'] }] }) };
    if (vol && hasVolume) {
      traces.push({ type: 'bar', x, y: run.price.map(r => r.volume), marker: { color: run.price.map(r => (r.close >= r.open ? t.gain : t.loss)), opacity: 0.45 }, name: 'Volume', yaxis: axisFor.vol, hovertemplate: '%{y:,.0f}<extra>Volume</extra>' });
      lay[axisFor.vol.replace('y', 'yaxis')].title = { text: 'Volume', font: { size: 9 } };
    }
    const shapes: any[] = [];
    panels.forEach((pn, i) => {
      const ya = axisFor['p' + i];
      pn.series.forEach((s, j) => traces.push({ ...lineTrace(x, s.y, palette[(i + j + 1) % palette.length], { width: 1.3, name: s.label, hover: `${s.label} %{y:,.2f}` }), yaxis: ya }));
      pn.levels.forEach(lv => shapes.push({ type: 'line', xref: 'paper', x0: 0, x1: 1, yref: ya.replace('y', 'y'), y0: lv, y1: lv, line: { color: t.muted, width: 1, dash: 'dot' } }));
      lay[ya.replace('y', 'yaxis')].title = { text: pn.title, font: { size: 9 } };
    });
    lay.shapes = shapes;

    if (jump != null) {                                   // zoom to one trade with some context either side
      const tr = run.trades.find(r => r.TradeNo === jump);
      if (tr) {
        const a = Math.max(0, x.indexOf(key(tr.EntryTime))), b = Math.max(a, x.indexOf(key(tr.ExitTime)));
        const pad = Math.max(8, Math.round((b - a) * 0.6));
        const lo = Math.max(0, a - pad), hi = Math.min(x.length - 1, b + pad);
        lay.xaxis.range = intraday ? [lo - 0.5, hi + 0.5] : [x[lo], x[hi]];
        const win = run.price.slice(lo, hi + 1);
        const mn = Math.min(...win.map(r => r.low), tr.EntryPrice, tr.ExitPrice), mx = Math.max(...win.map(r => r.high), tr.EntryPrice, tr.ExitPrice);
        lay.yaxis.range = [mn - (mx - mn) * 0.06, mx + (mx - mn) * 0.06];
      }
    }
    return { data: traces, layout: lay, totalHeight: height + extras.length * 110 };
  }, [t, run, kind, vol, marks, links, labels, signals, off, jump, x, intraday, overlays, panels, hasVolume, height]);

  const rows = useMemo(() => run.trades.flatMap(tr => [
    [key(tr.EntryTime), tr.Side === 'Long' ? 'Buy' : 'Sell short', tr.EntryPrice.toFixed(2), Math.abs(tr.Size), tr.TradeNo],
    [key(tr.ExitTime), tr.Side === 'Long' ? 'Sell' : 'Buy to cover', tr.ExitPrice.toFixed(2), Math.abs(tr.Size), tr.TradeNo]]), [run.trades]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
        <div className="flex gap-[7px]" role="group" aria-label="Chart style">
          {([['candles', 'Candles'], ['ohlc', 'OHLC bars'], ['line', 'Line']] as [Kind, string][]).map(([k, l]) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{l}</Chip>)}
        </div>
        <div className="flex gap-[7px]" role="group" aria-label="Chart layers">
          <Chip active={marks} onClick={() => setMarks(v => !v)}>Buy / sell markers</Chip>
          <Chip active={signals} onClick={() => setSignals(v => !v)}>Signal bars</Chip>
          <Chip active={links} onClick={() => setLinks(v => !v)}>Trade lines</Chip>
          <Chip active={labels} onClick={() => setLabels(v => !v)}>Labels</Chip>
          {hasVolume && <Chip active={vol} onClick={() => setVol(v => !v)}>Volume</Chip>}
        </div>
        {run.trades.length > 0 && <label className="flex items-center gap-2 text-base13 text-body">Jump to trade
          <Select className="!w-[220px]" value={jump ?? ''} onChange={e => setJump(e.target.value === '' ? null : +e.target.value)}>
            <option value="">Show everything</option>
            {run.trades.map(tr => <option key={tr.TradeNo} value={tr.TradeNo}>#{tr.TradeNo} {key(tr.EntryTime).slice(0, 10)} {tr.NetPnL >= 0 ? '▲' : '▼'} {inrSigned(tr.NetPnL)}</option>)}
          </Select></label>}
      </div>
      {source && <div className="flex flex-wrap items-end gap-2 mb-3" aria-label="Add an indicator to the chart">
        <label className="text-base13 text-body">Add indicator
          <Select className="!w-[200px]" value={pick} onChange={e => { setPick(e.target.value); setPickParams({}); }}>
            {Array.from(new Set(catalog.filter(c => c.name !== 'volume' && !['close', 'open', 'high', 'low'].includes(c.name)).map(c => c.group))).map(g =>
              <optgroup key={g} label={g}>{catalog.filter(c => c.group === g && c.name !== 'volume' && !['close', 'open', 'high', 'low'].includes(c.name)).map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</optgroup>)}
          </Select></label>
        {spec && Object.entries(spec.params).map(([k, d]) => <label key={k} className="text-chip text-muted">{k}<Input type="number" min={0} step="any" className="!w-[74px]" value={pickParams[k] ?? (d as number)} onChange={e => setPickParams(v => ({ ...v, [k]: +e.target.value }))} /></label>)}
        <Button disabled={adding} onClick={addIndicator}>{adding ? 'Adding…' : 'Add to chart'}</Button>
        {extras.map((e, i) => <Chip key={e.label} active onClick={() => setExtras(x2 => x2.filter((_, j) => j !== i))}>{e.label} ×</Chip>)}
        {spec && <span className="basis-full text-chip text-muted">{spec.desc}. {spec.overlay ? 'Drawn on the price chart.' : 'Drawn in its own panel below.'}</span>}
      </div>}
      {addError && <div className="mb-2"><Banner kind="warn" onClose={() => setAddError(null)}>{addError}</Banner></div>}
      {overlays.length > 0 && <div className="flex flex-wrap gap-[7px] mb-2" aria-label="Indicator overlays">
        {overlays.map((o, i) => <LegendChip key={o.label} color={o.marker === 'bullish' ? t.gain : o.marker === 'bearish' ? t.loss : palette[i % palette.length]} label={o.label} off={off['o' + i]} onClick={() => setOff(s => ({ ...s, ['o' + i]: !s['o' + i] }))} />)}</div>}
      <ChartFrame columns={['Date', 'Action', 'Fill price', 'Shares', 'Trade']} rows={rows} caption="Buy and sell points">
        <Plot data={data} layout={layout} height={totalHeight} />
      </ChartFrame>
      {jump != null && <TradeInspector trade={run.trades.find(r => r.TradeNo === jump)} explain={run.explain?.[String(jump)]}
        onPrev={() => { const i = run.trades.findIndex(r => r.TradeNo === jump); if (i > 0) setJump(run.trades[i - 1].TradeNo); }}
        onNext={() => { const i = run.trades.findIndex(r => r.TradeNo === jump); if (i < run.trades.length - 1) setJump(run.trades[i + 1].TradeNo); }} />}
      {jump == null && run.trades.length > 0 && run.explain && Object.keys(run.explain).length > 0 && <p className="text-base13 text-body mt-3">Pick a trade in <strong>Jump to trade</strong> to see exactly why it entered and why it exited, with the numbers. Hovering a marker shows the same reason.</p>}
      <p className="text-chip text-muted mt-2">
        ▲ Buy and ▼ Sell sit at the exact fill price on the bar where the order filled, which is the open of the bar after the signal bar closed. Hollow markers are shorts; a hollow diamond is a position still open at the end of the test.
        Circles mark the bar whose close fired the signal. Dotted lines join each entry to its exit: green for a profit, red for a loss after costs. Drag to pan, scroll to zoom, double-click to reset.
        {run.price.length > 2500 && ' Long history: the line style is the default for speed; switch to Candles and zoom in for detail.'}
      </p>
    </div>
  );
}


function ReasonCard({ title, r }: { title: string; r?: Reason }) {
  if (!r) return null;
  return (
    <div className="border border-line rounded-pill p-3 bg-surface min-w-0">
      <h4 className="font-semibold mb-1">{title}</h4>
      <p className="text-base13 text-body mb-2">{r.summary}</p>
      {r.items.length > 0 && <>
        <p className="text-chip text-muted mb-1">{r.logic === 'OR' ? 'Any one of these conditions is enough (OR).' : r.logic === 'NOT' ? 'None of these may be true (NOT).' : 'All of these had to be true (AND).'} Values are from the signal bar.</p>
        <ul className="grid gap-1">{r.items.map((i, k) => (
          <li key={k} className="flex gap-2 items-start text-base13">
            <Icon name={i.met ? 'check' : 'cross'} size={14} className={i.met ? 'text-gain mt-[3px]' : 'text-muted mt-[3px]'} />
            <span className="min-w-0"><span className={i.met ? 'text-text' : 'text-muted'}>{i.text}</span><br /><span className="text-chip text-muted num break-words">{i.values}</span>
              {i.worked && i.worked.length > 0 && <details className="mt-1"><summary className="text-chip text-primary cursor-pointer">Show the step-by-step working</summary>
                <ol className="grid gap-1 mt-1 pl-1">{i.worked.map((w, n) => (
                  <li key={n} className="text-chip text-body num break-words">{w.text}{w.ok != null && <strong className={w.ok ? 'text-gain ml-1' : 'text-loss ml-1'}>{w.ok ? 'PASS' : 'FAIL'}</strong>}</li>))}</ol></details>}</span>
          </li>))}</ul></>}
    </div>
  );
}

function TradeInspector({ trade, explain, onPrev, onNext }: { trade?: Trade; explain?: { entry: Reason; exit: Reason }; onPrev: () => void; onNext: () => void }) {
  if (!trade) return null;
  return (
    <section className="mt-4 border border-line rounded-pill p-3 bg-canvas" aria-label={`Why trade ${trade.TradeNo} happened`}>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <h3 className="text-section font-semibold">Trade #{trade.TradeNo}: {trade.Side === 'Long' ? 'Buy' : 'Sell short'} {Math.abs(trade.Size)} shares</h3>
        <span className={`num text-base13 ${trade.NetPnL >= 0 ? 'text-gain' : 'text-loss'}`}>{trade.NetPnL >= 0 ? '▲' : '▼'} {inrSigned(trade.NetPnL, 2)} ({trade.ReturnPct.toFixed(2)}%) after costs</span>
        <span className="flex-1" /><Button onClick={onPrev}>Previous trade</Button><Button onClick={onNext}>Next trade</Button>
      </div>
      {explain ? <div className="grid lg:grid-cols-2 gap-3"><ReasonCard title="Why we entered" r={explain.entry} /><ReasonCard title="Why we exited" r={explain.exit} /></div>
        : <p className="text-body">No explanation is stored for this trade.</p>}
    </section>
  );
}
