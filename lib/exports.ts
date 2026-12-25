import { api } from './api';
import { about, batchRows, latin1, safe, summaryTable, toCsv, tradeTable, type Cell } from './reportRows';
import { barDate } from './signals';
import { luckNote, priceNote, survivorNote } from './evidence';
type Row = Record<string, any>;
export async function report(path: string) {
  const url = new URL(path, location.origin),
    [, , area, id, key] = url.pathname.split('/'),
    q = url.searchParams;
  const format = q.get('format'),
    label = q.get('run') || q.get('window');
  if (area === 'reports') {
    const r = await api('/api/backtests/' + id + '/results'),
      run = r.runs.find((w: Row) => w.label === label) || r.runs[0];
    if (format === 'html') {
      const page = await fetch(run.native_html_path);
      if (!page.ok) throw Error('The interactive chart for this run is not available.');
      return page.blob();
    }
    if (format === 'json')
      return new Blob([JSON.stringify(r, null, 2)], {
        type: 'application/json',
      });
    return runReport(format!, r, run);
  }
  return summaryReport(area, id, key, format!, q);
}
// Many runs: what was selected, then one row per run without trades.
async function summaryReport(area: string, id: string, key: string, format: string, q: URLSearchParams) {
  let rows: Row[], details: [string, Cell][];
  if (area === 'universe') {
    const all: Row[] = (await api('/api/universe/runs/' + key + '/results')).rows;
    const matches = new Map(all.map((row) => [row.backtest_id, row]));
    rows = (q.get('ids') ?? '').split(',').flatMap((i) => matches.get(i) ?? [])
      .map((r) => ({ ...r, strategyName: r.strategy, runId: r.backtest_id }));
    const signal = rows[0]?.signalDay;
    details = [
      ['Export', 'Top 100 scan matches'],
      ['Scan ID', key],
      ['Signal date', signal == null ? 'Not recorded' : barDate(signal)],
      ['Selection', 'Matches shown on screen, in the same order'],
      ['Company list', survivorNote()],
      ['Selection risk', luckNote],
    ];
  } else {
    const batch = await api('/api/batches/' + id);
    const window = q.get('window') || Object.keys(batch.items[0]?.windows ?? {})[0],
      type = q.get('type') || 'All',
      show = q.get('show') || 'all';
    rows = batchRows(batch.items, window, type, show)
      .map((r) => ({ ...r, instrument: batch.instrument, strategyName: r.name, runId: r.id }));
    details = [
      ['Export', 'Multiple strategies summary'],
      ['Batch ID', id],
      ['Window', window],
      ['Type filter', type],
      ['Show filter', { all: 'All', traded: 'Made trades', failed: 'Failed or skipped' }[show] ?? show],
    ];
  }
  details = [
    ['Data', 'Simulated preview. Figures replay sample backtests; changing settings does not recalculate them.'],
    ...details,
    ['Rows', rows.length],
  ];
  const table = summaryTable(rows);
  if (format === 'pdf') {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    let y = 18;
    const line = (text: string, size = 9) => {
      doc.setFontSize(size);
      for (const part of doc.splitTextToSize(latin1(text), 182)) {
        if (y > 282) { doc.addPage(); y = 16; }
        doc.text(part, 14, y);
        y += size * 0.55;
      }
    };
    line('Backtesting Studio | Strategy summaries', 15);
    y += 3;
    for (const [label, value] of details) line(label + ': ' + value);
    for (const r of table.slice(1)) {
      y += 3;
      line(table[0]
        .map((label, i) => label + ': ' + (typeof r[i] === 'number' && !Number.isInteger(r[i]) ? +(r[i] as number).toFixed(4) : r[i]))
        .join(' | '));
    }
    return doc.output('blob');
  }
  const sheet: Cell[][] = [...details, [''], ...table];
  if (format === 'xlsx') {
    const { default: write } = await import('write-excel-file/browser');
    return write(sheet.map((row) => row.map((value) => ({ value: safe(value) }))) as any).toBlob();
  }
  return new Blob([toCsv(sheet)], { type: 'text/csv' });
}
// One run: the settings and headline figures, then every trade.
async function runReport(format: string, result: Row, run: Row) {
  const details = about(result, run), trades = tradeTable(result, run);
  details.splice(details.findIndex(([label]) => label === 'Price convention') + 1, 0,
    ['Dividends and splits', priceNote(result.data.meta, result.data.quality)]);
  if (format === 'xlsx') {
    const { default: write } = await import('write-excel-file/browser');
    const sheet: Cell[][] = [...details, [''], ...trades];
    return write(sheet.map((row) => row.map((value) => ({ value: safe(value) }))) as any).toBlob();
  }
  if (format === 'pdf') {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    let y = 18;
    const line = (text: string, size = 9) => {
      doc.setFontSize(size);
      for (const part of doc.splitTextToSize(latin1(text), 182)) {
        if (y > 282) { doc.addPage(); y = 16; }
        doc.text(part, 14, y);
        y += size * 0.55;
      }
    };
    const money = (v: Cell) => (typeof v === 'number' ? v.toFixed(2) : String(v));
    line('Backtesting Studio | Backtest report', 15);
    y += 3;
    for (const [label, value] of details)
      line(label + ': ' + (typeof value === 'number' && !Number.isInteger(value) ? +value.toFixed(4) : value));
    y += 4;
    line('Trades (INR)', 12);
    if (!run.trades.length) line('No trades in this window.');
    for (const t of run.trades)
      line(`${t.TradeNo}. ${t.Side}, ${t.Status}: ${String(t.EntryTime).slice(0, 10)} at ${money(t.EntryPrice)} to ${String(t.ExitTime).slice(0, 10)} at ${money(t.ExitPrice)}, quantity ${t.Size}, net P&L ${money(t.NetPnL)}`);
    return doc.output('blob');
  }
  if (format === 'csv_zip') {
    const { zipSync, strToU8 } = await import('fflate');
    return new Blob([zipSync({
      'about.csv': strToU8(toCsv([['Field', 'Value'], ...details])),
      'trades.csv': strToU8(toCsv(trades)),
    })], { type: 'application/zip' });
  }
  return new Blob([toCsv(trades)], { type: 'text/csv' });
}
export function onDownload(event: MouseEvent) {
  const a = (event.target as Element)?.closest<HTMLAnchorElement>(
    'a[href^="/api/"]',
  );
  if (!a) return;
  event.preventDefault();
  report(a.href)
    .then((blob) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      const url = new URL(a.href),
        [, , area, id] = url.pathname.split('/');
      link.download =
        (area === 'reports' ? id + '_trades.' : 'synthetic-preview.') + url.searchParams.get('format');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    })
    .catch((e) => alert(e.message));
}
