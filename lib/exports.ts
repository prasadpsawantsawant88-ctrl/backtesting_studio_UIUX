import { api } from './api';
import { about, latin1, safe, toCsv, tradeTable, type Cell } from './reportRows';
type Row = Record<string, any>;
export async function report(path: string) {
  const url = new URL(path, location.origin),
    [, , area, id, key] = url.pathname.split('/'),
    q = url.searchParams;
  const format = q.get('format'),
    label = q.get('run') || q.get('window');
  let rows: Row[] = [];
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
  } else if (area === 'universe') {
    rows = (await api('/api/universe/runs/' + key + '/results')).rows;
    if (q.has('ids')) {
      const matches = new Map(rows.map(row => [row.backtest_id, row]));
      rows = q.get('ids')!.split(',').flatMap(id => matches.get(id) ?? []);
    }
  } else
    rows = (await api('/api/batches/' + id)).items.flatMap((t: Row) =>
      Object.values(t.windows).map((w) => ({
        strategy: t.name,
        ...(w as Row),
      })),
    );
  const keys = Object.keys(rows[0] || {}).filter(
    (k) => typeof rows[0][k] !== 'object' || rows[0][k] == null,
  );
  const clean = (v: any) =>
    typeof v === 'string' && /^[=+@-]/.test(v) ? "'" + v : (v ?? '');
  const data = [
    ['Synthetic preview', ...keys],
    ...rows.map((r, i) => [i + 1, ...keys.map((k) => clean(r[k]))]),
  ];
  if (format === 'xlsx') {
    const { default: write } = await import('write-excel-file/browser');
    return write(
      data.map((row) => row.map((value) => ({ value }))) as any,
    ).toBlob();
  }
  if (format === 'pdf') {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.text('Backtesting Studio | Synthetic preview', 14, 18);
    doc.setFontSize(9);
    let y = 30;
    for (const r of rows) {
      const line =
        r.strategy + '   ' + r.window + '   Return ' + Number(r.total_return_pct).toFixed(2) + '%';
      if (y > 280) {
        doc.addPage();
        y = 16;
      }
      doc.text(line, 14, y);
      y += 7;
    }
    return doc.output('blob');
  }
  const csv = data
    .map((row) =>
      row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(','),
    )
    .join('\r\n');
  if (format === 'csv_zip') {
    const { zipSync, strToU8 } = await import('fflate');
    return new Blob([zipSync({ 'sample.csv': strToU8(csv) })], {
      type: 'application/zip',
    });
  }
  return new Blob([csv], { type: 'text/csv' });
}
// One run: the settings and headline figures, then every trade.
async function runReport(format: string, result: Row, run: Row) {
  const details = about(result, run), trades = tradeTable(result, run);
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
