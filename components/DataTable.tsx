'use client';
// Sortable, paginated table with sticky header, tabular numerals and a sticky first column on narrow screens.
import { useMemo, useState, type ReactNode } from 'react';
import { Icon } from './Icons';
import { Button, cx } from './ui';

export interface Col<T> { key: string; label: string; align?: 'left' | 'right'; render?: (r: T) => ReactNode; sortValue?: (r: T) => number | string | null; tip?: string }
export function DataTable<T extends Record<string, any>>({ cols, rows, caption, dense, pageSizes = [25, 50, 100], initialSort, empty, rowKey, footnote }: {
  cols: Col<T>[]; rows: T[]; caption: string; dense?: boolean; pageSizes?: number[]; initialSort?: { key: string; desc?: boolean }; empty?: string; rowKey?: (r: T, i: number) => string | number; footnote?: ReactNode;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [size, setSize] = useState(pageSizes[0]); const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rows; const c = cols.find(x => x.key === sort.key); if (!c) return rows;
    const val = (r: T) => (c.sortValue ? c.sortValue(r) : (r[c.key] as any));
    return [...rows].sort((a, b) => { const x = val(a), y = val(b); if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1); });
  }, [rows, sort, cols]);
  const pages = Math.max(1, Math.ceil(sorted.length / size)); const p = Math.min(page, pages - 1);
  const view = sorted.slice(p * size, p * size + size);
  const th = (c: Col<T>, i: number) => (
    <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
      className={cx('sticky top-0 z-10 bg-canvas border-b border-line px-3 font-semibold text-body whitespace-nowrap', c.align === 'right' ? 'text-right' : 'text-left', i === 0 && 'max-sm:left-0 max-sm:z-20')} style={{ height: dense ? 32 : 36 }}>
      {!c.label?<span className="sr-only">Actions</span>:<button className="inline-flex items-center gap-1" onClick={() => setSort(s => (s?.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: false }))} title={c.tip}>
        {c.label}{sort?.key === c.key && <Icon name={sort.desc ? 'down' : 'up'} size={11} />}
      </button>}
    </th>
  );
  return (
    <div>
      <div className="overflow-auto rounded-card max-h-[560px] border border-line">
        <table className="data-table w-full text-base13 border-collapse"><caption className="sr-only">{caption}</caption>
          <thead><tr>{cols.map(th)}</tr></thead>
          <tbody>
            {view.length === 0 && <tr><td colSpan={cols.length} className="px-3 py-8 text-center text-muted">{empty ?? 'Nothing to show yet.'}</td></tr>}
            {view.map((r, i) => (
              <tr key={rowKey ? rowKey(r, i) : i}>
                {cols.map((c, j) => <td key={c.key} className={cx('px-3 border-b border-line whitespace-nowrap num bg-inherit', c.align === 'right' ? 'text-right' : 'text-left', j === 0 && 'max-sm:sticky max-sm:left-0 max-sm:bg-surface')} style={{ height: dense ? 32 : 36 }}>{c.render ? c.render(r) : (r[c.key] ?? 'n/a')}</td>)}
              </tr>))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3 mt-2 text-chip text-muted flex-wrap">
        <div className="flex items-center gap-3 max-sm:w-full max-sm:justify-between sm:contents">
          <span>{sorted.length} row{sorted.length === 1 ? '' : 's'}</span><span className="flex-1 max-sm:hidden" />
          <label className="flex items-center gap-1">Rows <select className="h-6 max-lg:h-11 border border-line bg-surface rounded-pill text-body" value={size} onChange={e => { setSize(+e.target.value); setPage(0); }}>{pageSizes.map(s => <option key={s}>{s}</option>)}</select></label>
        </div>
        <div className="flex items-center gap-3 whitespace-nowrap max-sm:w-full max-sm:justify-center">
          <Button variant="ghost" className="!h-6" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">Previous</Button>
          <span className="num">{p + 1} / {pages}</span>
          <Button variant="ghost" className="!h-6" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page">Next</Button>
        </div>
      </div>
      {footnote && <p className="text-chip text-muted mt-1">{footnote}</p>}
    </div>
  );
}
