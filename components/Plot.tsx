'use client';
// Plotly wrapper: design-spec colours, responsive axis labels, thin grid, dark tooltips.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, cx } from './ui';

export interface Tokens { [k: string]: string }
const NAMES = ['surface', 'border', 'grid', 'text', 'text-body', 'muted', 'primary', 'tooltip', 'coral', 'yellow', 'ink', 'sage', 'plum', 'blue', 'teal-line', 'red-line', 'gain', 'loss', 'benchmark'];

/** Reads the CSS colour tokens; re-reads when the theme attribute changes. */
export function useTokens(): Tokens {
  const read = () => { const cs = getComputedStyle(document.documentElement); return Object.fromEntries(NAMES.map(n => [n, cs.getPropertyValue(`--${n}`).trim()])); };
  const [t, setT] = useState<Tokens>({});
  useEffect(() => {
    setT(read());
    const mo = new MutationObserver(() => setT(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return t;
}
export function rgba(hex: string, a: number) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec((hex || '').trim());
  if (!m) return `rgba(128,128,128,${a})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}
function useNarrow() {
  const [n, setN] = useState(false);
  useEffect(() => { const f = () => setN(window.innerWidth < 1024); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return n;
}

export function baseLayout(t: Tokens, narrow: boolean, extra: Record<string, any> = {}) {
  const axisFont = { size: narrow ? 11 : 12, color: t['text-body'] };
  const axis = { gridcolor: t.grid, gridwidth: 0.9, zeroline: false, linecolor: t.border, tickfont: axisFont, automargin: true };
  return {
    paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', autosize: true,
    font: { family: '"Inter Variable", "Segoe UI", system-ui, sans-serif', color: t['text-body'], size: 12 },
    margin: { l: 48, r: 18, t: 8, b: 34 }, hovermode: 'x unified', showlegend: false,
    hoverlabel: { bgcolor: t.tooltip, bordercolor: t.tooltip, font: { color: '#ffffff', size: 13 } },
    xaxis: { ...axis, ...(extra.xaxis || {}) }, yaxis: { ...axis, ...(extra.yaxis || {}) },
    ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'xaxis' && k !== 'yaxis')),
  };
}

export function Plot({ data, layout, height = 321, onReady }: { data: any[]; layout?: Record<string, any>; height?: number; onReady?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useTokens(); const narrow = useNarrow();
  useEffect(() => {
    if (!ref.current || !t.grid) return;
    let dead = false; const el = ref.current;
    import('plotly.js-dist-min').then(mod => {
      if (dead) return; const P = mod.default ?? mod;
      P.react(el, data, { ...baseLayout(t, narrow, layout), height: Math.max(height, narrow ? 280 : 0) },
        { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['lasso2d', 'select2d'], toImageButtonOptions: { format: 'png', filename: 'chart' } });
      onReady?.();
    });
    return () => { dead = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, layout, t, narrow, height]);
  useEffect(() => { const el = ref.current; return () => { if (el) import('plotly.js-dist-min').then(m => { try { (m.default ?? m).purge?.(el); } catch {} }); }; }, []);
  return <div ref={ref} style={{ minHeight: Math.max(height, narrow ? 280 : 0) }} className="w-full" />;
}

/** Chart plus the accessibility "view as table" toggle required by the design spec. */
export function ChartFrame({ children, columns, rows, caption }: { children: ReactNode; columns: string[]; rows: (string | number)[][]; caption: string }) {
  const [table, setTable] = useState(false);
  return (
    <div>
      <div className="flex justify-end -mb-1"><Button variant="ghost" className="!h-6 !px-2 text-chip" aria-pressed={table} onClick={() => setTable(v => !v)}>{table ? 'View chart' : 'View as table'}</Button></div>
      {table ? (
        <div className="max-h-[321px] overflow-auto border border-line">
          <table className="data-table w-full text-base13"><caption className="sr-only">{caption}</caption>
            <thead className="sticky top-0 bg-surface"><tr>{columns.map((c, j) => <th key={c} scope="col" className={(j ? 'text-right' : 'text-left') + ' font-semibold px-2 py-1 border-b border-line'}>{c}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 2000).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={(j ? 'text-right ' : '') + 'px-2 py-1 border-b border-line num'}>{c}</td>)}</tr>)}</tbody></table>
        </div>
      ) : children}
    </div>
  );
}
export const lineTrace = (x: any[], y: any[], color: string, opts: Record<string, any> = {}) => ({ x, y, type: 'scatter', mode: 'lines', line: { color, width: opts.width ?? 2, dash: opts.dash, shape: opts.shape ?? 'linear' }, name: opts.name, hovertemplate: opts.hover, ...(opts.fill ? { fill: 'tozeroy', fillcolor: rgba(color, opts.fillAlpha ?? 0.16) } : {}), visible: opts.hidden ? 'legendonly' : true });
export { cx };
