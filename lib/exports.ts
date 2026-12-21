import { api } from './api';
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
    if (format === 'html') return (await fetch(run.native_html_path)).blob();
    if (format === 'json')
      return new Blob([JSON.stringify(r, null, 2)], {
        type: 'application/json',
      });
    rows = run.trades;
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
        r.TradeNo != null
          ? 'Trade ' +
            r.TradeNo +
            '   ' +
            r.EntryTime +
            ' to ' +
            r.ExitTime +
            '   Net P&L ' +
            Number(r.NetPnL).toFixed(2)
          : r.strategy +
            '   ' +
            r.window +
            '   Return ' +
            Number(r.total_return_pct).toFixed(2) +
            '%';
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
      link.download =
        'synthetic-preview.' + new URL(a.href).searchParams.get('format');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    })
    .catch((e) => alert(e.message));
}
