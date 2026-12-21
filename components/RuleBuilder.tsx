'use client';
// No-code rule builder. A group is { logic, conditions: [condition | group] }. Updates are immutable and addressed by index path.
import { useState } from 'react';
import {describe} from '@/lib/ruleSummary';
import { Icon } from './Icons';
import { Banner, Button, Select, Input, cx } from './ui';
import { useApp } from '@/lib/state';

type Path = number[];
const MAX_DEPTH = 4;
const OPS: [string, string][] = [
  ['gt', 'is above'], ['ge', 'is at or above'], ['lt', 'is below'], ['le', 'is at or below'], ['eq', 'equals'],
  ['crosses_above', 'crosses above'], ['crosses_below', 'crosses below'],
  ['rising_for', 'has risen for N bars in a row'], ['falling_for', 'has fallen for N bars in a row'],
  ['pct_change_gte', 'has changed by at least (%)'], ['pct_change_lte', 'has changed by at most (%), negative = a fall'],
];
const isGroup = (n: any) => n && Array.isArray(n.conditions);
const isCross = (op: string) => op.startsWith('crosses');
const isPct = (op: string) => op.startsWith('pct_');
const isTrend = (op: string) => op.endsWith('_for');

const newCondition = () => ({ left: { ind: 'close', params: {} }, operator: 'gt', right: { ind: 'sma', params: { period: 20 } } });
const I = (ind: string, params: Record<string, number> = {}) => ({ ind, params });
const C = (left: any, operator: string, right: any) => ({ left, operator, right });
/** One-click starting points, in the spirit of other platforms' strategy templates. */
export const TEMPLATES: { label: string; cond: any }[] = [
  { label: 'Price is above VWAP', cond: C(I('close'), 'gt', I('vwap', { period: 20 })) },
  { label: 'Price crosses above VWAP', cond: C(I('close'), 'crosses_above', I('vwap', { period: 20 })) },
  { label: 'Price crosses below VWAP', cond: C(I('close'), 'crosses_below', I('vwap', { period: 20 })) },
  { label: 'RSI oversold (below 30)', cond: C(I('rsi', { period: 14 }), 'lt', { value: 30 }) },
  { label: 'RSI overbought (above 70)', cond: C(I('rsi', { period: 14 }), 'gt', { value: 70 }) },
  { label: 'Golden cross (SMA 50 over SMA 200)', cond: C(I('sma', { period: 50 }), 'crosses_above', I('sma', { period: 200 })) },
  { label: 'Death cross (SMA 50 under SMA 200)', cond: C(I('sma', { period: 50 }), 'crosses_below', I('sma', { period: 200 })) },
  { label: 'MACD crosses above its signal', cond: C(I('macd_line', { fast: 12, slow: 26 }), 'crosses_above', I('macd_signal', { fast: 12, slow: 26, signal: 9 })) },
  { label: 'MACD crosses below its signal', cond: C(I('macd_line', { fast: 12, slow: 26 }), 'crosses_below', I('macd_signal', { fast: 12, slow: 26, signal: 9 })) },
  { label: 'Breakout: close above prior 20-bar high', cond: C(I('close'), 'gt', I('rolling_high', { period: 20 })) },
  { label: 'Breakdown: close below prior 20-bar low', cond: C(I('close'), 'lt', I('rolling_low', { period: 20 })) },
  { label: 'Close above Supertrend', cond: C(I('close'), 'gt', I('supertrend', { period: 10, mult: 3 })) },
  { label: 'Close below Supertrend', cond: C(I('close'), 'lt', I('supertrend', { period: 10, mult: 3 })) },
  { label: 'Trending market (ADX above 25)', cond: C(I('adx', { period: 14 }), 'gt', { value: 25 }) },
  { label: 'Volume spike (2x its 20-bar average)', cond: C(I('relative_volume', { period: 20 }), 'gt', { value: 2 }) },
  { label: 'Close below lower Bollinger band', cond: C(I('close'), 'lt', I('bb_lower', { period: 20, mult: 2 })) },
  { label: 'Close above upper Bollinger band', cond: C(I('close'), 'gt', I('bb_upper', { period: 20, mult: 2 })) },
  { label: 'Close rising for 3 bars', cond: C(I('close'), 'rising_for', { value: 3 }) },
  { label: 'Close above Donchian 20 midline', cond: C(I('close'), 'gt', I('donchian_mid', { period: 20 })) },
  { label: 'Money flow strong (MFI above 60)', cond: C(I('mfi', { period: 14 }), 'gt', { value: 60 }) },
];
const newGroup = () => ({ logic: 'AND', conditions: [newCondition()] });

function getAt(root: any, path: Path) { return path.reduce((n, i) => n.conditions[i], root); }
function edit(root: any, path: Path, fn: (parent: any, idx: number) => void) {
  const copy = structuredClone(root);
  if (path.length === 0) return copy;
  fn(getAt(copy, path.slice(0, -1)), path[path.length - 1]);
  return copy;
}
/** Depth-first leaf numbering used by the backend's error messages ("<group> condition #N"). */
function leafNumbers(group: any, start = { n: 0 }, out = new Map<any, number>()) {
  for (const c of group.conditions) { if (isGroup(c)) leafNumbers(c, start, out); else out.set(c, ++start.n); }
  return out;
}

export function RuleBuilder({ group, onChange, errors = {}, isEntry }: { group: any; onChange: (g: any) => void; errors?: Record<number, string[]>; isEntry: boolean }) {
  const nums = leafNumbers(group);
  return <GroupView root={group} path={[]} group={group} onChange={onChange} nums={nums} errors={errors} isEntry={isEntry} />;
}

function GroupView({ root, path, group, onChange, nums, errors, isEntry }: any) {
  const { catalog, catalogMap } = useApp();
  const depth = path.length + 1;
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const set = (p: Path, fn: (parent: any, idx: number) => void) => onChange(edit(root, p, fn));
  const setLogic = (logic: string) => onChange(path.length ? edit(root, path, (par, i) => { par.conditions[i].logic = logic; }) : { ...root, logic });
  const mutateSelf = (fn: (g: any) => void) => { const c = structuredClone(root); fn(getAt(c, path)); onChange(c); };
  const move = (from: number, to: number) => mutateSelf(g => { if (to < 0 || to >= g.conditions.length) return; const [x] = g.conditions.splice(from, 1); g.conditions.splice(to, 0, x); });
  return (
    <div className={cx('border border-line rounded-pill bg-surface', depth > 1 && 'sm:ml-4 mt-2')} style={depth > 1 ? { borderLeft: '3px solid var(--tab-line)' } : undefined}>
      <div className="flex flex-wrap items-center gap-2 px-3 py-1 min-h-[40px] border-b border-line bg-canvas">
        <span className="text-base13 text-body">Match</span>
        <Select aria-label="Group logic" className="max-w-full !w-[190px]" value={group.logic} onChange={e => setLogic(e.target.value)}>
          <option value="AND">all of these (AND)</option><option value="OR">any of these (OR)</option><option value="NOT">none of these (NOT)</option>
        </Select>
        <span className="flex-1" />
        <Select aria-label="Add from a template" className="max-w-full !w-[190px]" value="" onChange={e => { const tpl = TEMPLATES[+e.target.value]; if (tpl) mutateSelf(g => g.conditions.push(structuredClone(tpl.cond))); }}>
          <option value="">Add from template…</option>{TEMPLATES.map((tp, i) => <option key={tp.label} value={i}>{tp.label}</option>)}
        </Select>
        <Select aria-label="Add a candlestick pattern" className="max-w-full !w-[200px]" value="" onChange={e => { const n = e.target.value; if (n) mutateSelf(g => g.conditions.push({ left: { ind: n, params: { ...(catalogMap[n]?.params ?? {}) } }, operator: 'eq', right: { value: 1 } })); }}>
          <option value="">Add candlestick pattern…</option>
          {(['bullish', 'bearish', 'neutral'] as const).map(b => <optgroup key={b} label={b === 'bullish' ? 'Bullish patterns' : b === 'bearish' ? 'Bearish patterns' : 'Neutral / indecision'}>
            {catalog.filter(c => c.group === 'Candlestick patterns' && c.pattern === b && !c.name.endsWith('_count')).map(c => <option key={c.name} value={c.name} title={c.desc}>{c.name.slice(4).replace(/_/g, ' ')}</option>)}</optgroup>)}
        </Select>
        <Button variant="ghost" className="whitespace-nowrap" onClick={() => mutateSelf(g => g.conditions.push(newCondition()))}>Add condition</Button>
        <Button variant="ghost" className="whitespace-nowrap" disabled={depth >= MAX_DEPTH} why={`Groups can be nested at most ${MAX_DEPTH} levels deep.`} onClick={() => mutateSelf(g => g.conditions.push(newGroup()))}>Add group</Button>
        {path.length > 0 && <Button variant="ghost" aria-label="Delete group" onClick={() => onChange(edit(root, path, (par, i) => { par.conditions.splice(i, 1); }))}><Icon name="trash" size={14} /></Button>}
      </div>
      <div className="p-2 grid gap-2">
        {group.conditions.length === 0 && <p className="text-chip text-muted px-1">No conditions yet.</p>}
        {group.conditions.map((node: any, i: number) => {
          const p = [...path, i];
          if (isGroup(node)) return <GroupView key={i} root={root} path={p} group={node} onChange={onChange} nums={nums} errors={errors} isEntry={isEntry} />;
          return (
            <div key={i} draggable={dragFrom === i} onDragEnd={() => setDragFrom(null)} onDragOver={e => dragFrom !== null && e.preventDefault()} onDrop={() => { if (dragFrom !== null) move(dragFrom, i); setDragFrom(null); }}>
              {i>0&&<span className="text-chip font-semibold text-primary">{group.logic==='AND'?'AND':'OR'}</span>}
              <ConditionRow cond={node} errs={errors[nums.get(node) ?? -1] ?? []} isEntry={isEntry}
                onChange={(c: any) => set(p, (par, idx) => { par.conditions[idx] = c; })}
                onDuplicate={() => mutateSelf(g => g.conditions.splice(i + 1, 0, structuredClone(node)))}
                onDelete={() => mutateSelf(g => g.conditions.splice(i, 1))}
                gripProps={{ onMouseDown: () => setDragFrom(i), onMouseUp: () => setDragFrom(null),
                  onKeyDown: (e: React.KeyboardEvent) => { if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); move(i, i - 1); } if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); move(i, i + 1); } } }} />
            </div>);
        })}
      </div>
    </div>
  );
}

function OperandEditor({ op, onChange, label, allowValue = true }: { op: any; onChange: (o: any) => void; label: string; allowValue?: boolean }) {
  const { catalog, catalogMap } = useApp();
  const isValue = op?.value !== undefined;
  const groups = Array.from(new Set(catalog.map(c => c.group)));
  const spec = !isValue ? catalogMap[op?.ind] : null;
  const pick = (v: string) => {
    if (v === '__value') return onChange({ value: 0 });
    const s = catalogMap[v]; onChange({ ind: v, params: { ...(s?.params ?? {}) } });
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2 max-w-full">
      <Select aria-label={label} className="max-w-full !w-[170px]" value={isValue ? '__value' : op?.ind} onChange={e => pick(e.target.value)} title={spec?.desc}>
        {groups.map(g => <optgroup key={g} label={g}>{catalog.filter(c => c.group === g).map(c => <option key={c.name} value={c.name}>{c.name.replaceAll('_',' ').toUpperCase()}</option>)}</optgroup>)}
        {allowValue && <option value="__value">A number</option>}
      </Select>
      {isValue && <Input aria-label={`${label} number`} type="number" step="any" className="max-w-full !w-[96px]" value={op.value??''} onChange={e => onChange({ value: e.target.value === '' ? null : +e.target.value })} />}
      {spec && Object.entries(spec.params).map(([k, d]) => (
        <span key={k} className="inline-flex items-center gap-1 text-chip text-muted">{k}
          <Input aria-label={`${label} ${k}`} type="number" step="any" min={0} className="max-w-full !w-[70px]" value={op.params?.[k] ?? d} onChange={e => onChange({ ...op, params: { ...op.params, [k]: +e.target.value } })} /></span>))}
    </span>
  );
}

function ConditionRow({ cond, errs, isEntry, onChange, onDuplicate, onDelete, gripProps }: any) {
  const op = cond.operator;
  const setOp = (o: string) => {
    const c = { ...cond, operator: o };
    if (isTrend(o)) { c.right = { value: isTrend(op) && typeof cond.right?.value === 'number' ? cond.right.value : 3 }; delete c.reference; }
    else if (isPct(o)) { c.right = { value: typeof cond.right?.value === 'number' && !isTrend(op) ? cond.right.value : 5 }; if (!isPct(op)) delete c.reference; }
    else { delete c.reference; if (isPct(op) || isTrend(op) || !c.right) c.right = { ind: 'sma', params: { period: 20 } }; }
    onChange(c);
  };
  const ref = cond.reference;
  const refTypes = [['', 'Choose a reference'], ['bars_ago', 'the same series N bars ago'], ['rolling_high', 'the highest value of the previous N bars'], ['rolling_low', 'the lowest value of the previous N bars'], ...(isEntry ? [] : [['entry_price', 'my entry price']])];
  const setRef = (t: string) => { const c = { ...cond }; if (!t) delete c.reference; else c.reference = t === 'bars_ago' ? { type: t, bars: 1 } : t === 'entry_price' ? { type: t } : { type: t, period: 20 }; onChange(c); };
  return (
    <div className={cx('flex flex-wrap items-center gap-2 p-3 border rounded-lg', errs.length ? 'border-loss' : 'border-line')}>
      <p className="w-full font-semibold text-base13 text-primary">{describe(cond)}</p>
      <button aria-label="Drag to reorder. Alt plus arrow keys also move this row." title="Drag, or Alt+Up / Alt+Down" className="cursor-grab text-icon" {...gripProps}><Icon name="grip" size={14} /></button>
      <OperandEditor label="Left side" op={cond.left} onChange={l => onChange({ ...cond, left: l })} allowValue={false} />
      <Select aria-label="Comparison" className="max-w-full !w-[230px]" value={op} onChange={e => setOp(e.target.value)}>{OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
      {isCross(op) && <span className="inline-flex items-center h-[22px] px-2 rounded-pill border border-line text-chip text-body" title="A crossover is an event: true only on the bar where the cross happens, not while one line stays above the other.">Only on the crossover bar</span>}
      {isTrend(op)
        ? <><Input aria-label="Bars in a row" type="number" min={1} max={250} suffix="bars" className="max-w-full !w-[110px]" value={cond.right?.value ?? ''} onChange={e => onChange({ ...cond, right: { value: e.target.value === '' ? null : Math.round(+e.target.value) } })} /></>
        : isPct(op)
        ? <><Input aria-label="Percent" type="number" step="any" suffix="%" className="max-w-full !w-[96px]" value={cond.right?.value ?? ''} onChange={e => onChange({ ...cond, right: { value: e.target.value === '' ? null : +e.target.value } })} />
            <span className="text-chip text-muted">compared with</span>
            <Select aria-label="Reference" className={cx('max-w-full !w-[260px]', !ref && 'border-loss')} value={ref?.type ?? ''} onChange={e => setRef(e.target.value)}>{refTypes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
            {ref?.type === 'bars_ago' && <Input aria-label="Bars ago" type="number" min={1} className="max-w-full !w-[72px]" value={ref.bars} onChange={e => onChange({ ...cond, reference: { type: 'bars_ago', bars: +e.target.value } })} />}
            {(ref?.type === 'rolling_high' || ref?.type === 'rolling_low') && <Input aria-label="Period" type="number" min={1} className="max-w-full !w-[72px]" value={ref.period} onChange={e => onChange({ ...cond, reference: { type: ref.type, period: +e.target.value } })} />}</>
        : <OperandEditor label="Right side" op={cond.right} onChange={r => onChange({ ...cond, right: r })} />}
      <span className="flex-1" />
      <Button variant="ghost" aria-label="Duplicate condition" onClick={onDuplicate}><Icon name="copy" size={14} /></Button>
      <Button variant="ghost" aria-label="Delete condition" onClick={onDelete}><Icon name="trash" size={14} /></Button>
      {errs.map((e: string, i: number) => <div key={i} className="basis-full flex gap-1 items-center text-chip text-loss"><Icon name="cross" size={12} />{e}</div>)}
    </div>
  );
}
export { newCondition, newGroup };
