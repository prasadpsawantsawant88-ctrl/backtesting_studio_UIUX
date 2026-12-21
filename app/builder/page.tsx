'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Banner, Button, Card, Field, Input, Section, Select, Skeleton, SyntheticRibbon, Tabs } from '@/components/ui';
import { PriceChart } from '@/components/PriceChart';
import { RuleBuilder } from '@/components/RuleBuilder';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';

const GROUPS = [['entry_rules', 'Entry'], ['exit_rules', 'Exit'], ['short_entry_rules', 'Short entry'], ['short_exit_rules', 'Short exit']];
const emptyGroup = (logic: string) => ({ logic, conditions: [] });

export default function Builder() {
  const { strategy, setStrategy, ready, toast, data, setData } = useApp();
  const [preview, setPreview] = useState<any>(null); const [pvLoading, setPvLoading] = useState(false); const [pvError, setPvError] = useState<string | null>(null);
  const [tab, setTab] = useState('entry_rules');
  const [check, setCheck] = useState<any>(null);
  const [showJson, setShowJson] = useState(false);
  const long_short = strategy.mode === 'long_short';
  const set = (patch: Record<string, any>) => setStrategy(s => ({ ...s, ...patch, preset: s.preset ? s.preset : null }));
  const setNested = (key: string, patch: Record<string, any>) => setStrategy(s => ({ ...s, [key]: { ...(s[key] ?? {}), ...patch } }));
  const num = (v: string) => (v === '' ? null : +v);

  // Debounced validation: errors are attached to the rows that caused them.
  useEffect(() => {
    if (!ready || !strategy.entry_rules) return;
    const t = setTimeout(() => api('/api/strategies/validate', { method: 'POST', body: { strategy } }).then(setCheck).catch(e => setCheck({ valid: false, errors: [e.message], warnings: [], description: '' })), 400);
    return () => clearTimeout(t);
  }, [strategy, ready]);

  const { rowErrors, generalErrors } = useMemo(() => {
    const rows: Record<string, Record<number, string[]>> = {}; const general: string[] = [];
    for (const e of check?.errors ?? []) {
      const m = e.match(/^(\w+) condition #(\d+): (.*)$/);
      if (m) { ((rows[m[1]] ??= {})[+m[2]] ??= []).push(m[3]); } else general.push(e);
    }
    return { rowErrors: rows, generalErrors: general };
  }, [check]);

  const runPreview = async () => {
    setPvLoading(true); setPvError(null);
    try { setPreview(await api('/api/strategies/preview', { method: 'POST', body: { strategy, data: { ...data, refresh: false } } })); }
    catch (e: any) { setPvError(e.message); setPreview(null); } finally { setPvLoading(false); }
  };
  if (!ready || !strategy.entry_rules) return <p className="p-6 text-body">Loading…</p>;
  const tabs = GROUPS.filter(([k]) => long_short || !k.startsWith('short')).map(([id, label]) => ({ id, label }));
  const group = strategy[tab] ?? emptyGroup(tab.includes('exit') ? 'OR' : 'AND');
  const save = async () => {
    try { const {sourceRun,scanSnapshot,...definition}=strategy; const r = await api('/api/strategies', { method: 'POST', body: definition }); toast(`Saved "${r.name}" as version ${r.version}.`); }
    catch (e: any) { toast(`Not saved: ${e.message}`, 'error'); }
  };
  return (
    <Card>
      <Tabs tabs={tabs} active={tab} onChange={setTab} right={<span className="text-chip text-muted hidden lg:block">Rules are checked after each bar closes; orders fill at the next open.</span>} />
      <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="p-4 lg:pl-[22px] lg:pr-6 grid gap-6 content-start">
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Strategy name"><Input value={strategy.name ?? ''} onChange={e => set({ name: e.target.value })} /></Field>
            <Field label="Direction"><Select value={strategy.mode} onChange={e => { const m = e.target.value; setStrategy(s => ({ ...s, mode: m, ...(m === 'long_short' ? { short_entry_rules: s.short_entry_rules ?? emptyGroup('AND'), short_exit_rules: s.short_exit_rules ?? emptyGroup('OR') } : { short_entry_rules: null, short_exit_rules: null }) })); if (m !== 'long_short' && tab.startsWith('short')) setTab('entry_rules'); }}>
              <option value="long_only">Long only</option><option value="long_short">Long and short</option></Select></Field>
            <Field label="Benchmark (optional)"><Input value={strategy.benchmark ?? ''} placeholder="e.g. ^NSEI" onChange={e => set({ benchmark: e.target.value || null })} /></Field>
          </div>
          <div>
            <Section title={`${tabs.find(t => t.id === tab)?.label} rules`} />
            {tab === 'exit_rules' && <p className="text-chip text-muted mb-2">If an entry and an exit rule are true on the same bar, the exit wins. Stop-loss and take-profit below also close the trade.</p>}
            <RuleBuilder group={group} isEntry={tab.includes('entry')} errors={rowErrors[tab] ?? {}} onChange={g => setStrategy(s => ({ ...s, [tab]: g, preset: null }))} />
          </div>
          <div>
            <Section title="Position size, risk limits and costs" />
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Sizing method"><Select value={strategy.position_sizing?.method} onChange={e => setNested('position_sizing', { method: e.target.value })}>
                <option value="percent_equity">Percent of equity</option><option value="percent_cash">Percent of cash</option><option value="fixed_units">Fixed shares</option><option value="fixed_cash">Fixed rupee amount</option><option value="risk_per_trade">Risk per trade (needs stop-loss)</option></Select></Field>
              <Field label="Size value"><Input type="number" value={strategy.position_sizing?.value ?? ''} onChange={e => setNested('position_sizing', { value: +e.target.value })} /></Field>
              <Field label="Lot size" helper="Only with fixed or risk sizing."><Input type="number" min={1} value={strategy.lot_size ?? 1} onChange={e => set({ lot_size: +e.target.value })} /></Field>
              <Field label="Stop-loss"><Input type="number" step="any" suffix="%" value={strategy.risk?.stop_loss_pct ?? ''} onChange={e => setNested('risk', { stop_loss_pct: num(e.target.value) })} /></Field>
              <Field label="Take-profit"><Input type="number" step="any" suffix="%" value={strategy.risk?.take_profit_pct ?? ''} onChange={e => setNested('risk', { take_profit_pct: num(e.target.value) })} /></Field>
              <Field label="Maximum holding"><Input type="number" suffix="bars" value={strategy.risk?.max_holding_bars ?? ''} onChange={e => setNested('risk', { max_holding_bars: num(e.target.value) })} /></Field>
              <Field label="Commission per side"><Input type="number" step="any" suffix="%" value={+(((strategy.costs?.commission_rate ?? 0) * 100).toFixed(4))} onChange={e => setNested('costs', { commission_rate: +e.target.value / 100 })} /></Field>
              <Field label="Slippage per side"><Input type="number" step="any" suffix="%" value={+(((strategy.costs?.slippage_rate ?? 0) * 100).toFixed(4))} onChange={e => setNested('costs', { slippage_rate: +e.target.value / 100 })} /></Field>
              <Field label="Trailing stop" helper="Follows the best price since entry; never loosens."><Input type="number" step="any" suffix="%" value={strategy.risk?.trailing_stop_pct ?? ''} onChange={e => setNested('risk', { trailing_stop_pct: num(e.target.value) })} /></Field>
              <Field label="Cooldown after a trade" helper="Bars to wait before re-entering."><Input type="number" min={1} suffix="bars" value={strategy.risk?.cooldown_bars ?? ''} onChange={e => setNested('risk', { cooldown_bars: num(e.target.value) })} /></Field>
              <Field label="Leverage" helper="1 means none."><Input type="number" min={1} step="any" value={strategy.leverage ?? 1} onChange={e => set({ leverage: +e.target.value })} /></Field>
            </div>
          </div>
        </div>
        <aside className="p-4 lg:pr-[22px] border-t lg:border-t-0 lg:border-l border-line grid gap-4 content-start" aria-label="Plain-English preview">
          <Section title="Plain-English preview" />
          {check == null ? <p className="text-body">Checking…</p> : <>
            {check.description && <p className="border-l-[3px] border-primary bg-canvas px-3 py-2 text-body whitespace-pre-line">{check.description}</p>}
            {generalErrors.map((e, i) => <Banner key={i} kind="error">{e}</Banner>)}
            {Object.values(rowErrors).some(r => Object.keys(r).length) && <Banner kind="error">Some conditions need attention. They are marked in the rule rows.</Banner>}
            {check.warnings?.map((w: string, i: number) => <Banner key={i} kind="warn">{w}</Banner>)}
            {check.valid && <p className="text-chip text-muted">This strategy is valid and can be backtested.</p>}
          </>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!check?.valid} why="Fix the problems listed above first." onClick={save}>Save strategy</Button>
            <Link href={strategy.instrument?'/new/#review':'/new/#asset'} onClick={e=>{if(!check?.valid)e.preventDefault()}}><Button disabled={!check?.valid} why="Fix the problems listed above first.">Set up backtest</Button></Link>
            <Button variant="ghost" onClick={() => setShowJson(v => !v)} aria-pressed={showJson}>{showJson ? 'Hide JSON' : 'View JSON'}</Button>
          </div>
          {showJson && <pre className="font-mono text-code bg-canvas border border-line p-3 overflow-auto max-h-[420px]">{JSON.stringify(strategy, null, 2)}</pre>}
        </aside>
      </div>
      <div className="border-t border-line p-4 lg:pl-[22px] lg:pr-[22px] grid gap-3">
        <Section title="Preview on chart" />
        <p className="text-chip text-muted -mt-2">Runs this strategy once on the data below and marks every buy and sell. Nothing is saved, and it is a quick look, not a full backtest.</p>
        <div className="grid sm:grid-cols-[1.2fr_1fr_1fr_1fr_auto] gap-3 items-end">
          <Field label="Symbol"><Input value={strategy.instrument ?? ''} placeholder="e.g. RELIANCE.NS" onChange={e => set({ instrument: e.target.value.trim() })} /></Field>
          <Field label="From"><Input type="date" value={data.start} onChange={e => setData({ start: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={data.end} onChange={e => setData({ end: e.target.value })} /></Field>
          <Field label="Bar size"><Select value={strategy.timeframe ?? '1d'} onChange={e => setStrategy(s => ({ ...s, timeframe: e.target.value }))}><option value="1m">1 minute</option><option value="5m">5 minutes</option><option value="15m">15 minutes</option><option value="30m">30 minutes</option><option value="1h">Hourly</option><option value="1d">Daily</option><option value="1wk">Weekly</option><option value="1mo">Monthly</option></Select></Field>
          <Field label="Data"><Select value={data.provider} onChange={e => setData({ provider: e.target.value })}><option value="yfinance">Yahoo Finance</option><option value="csv">Manual CSV</option><option value="synthetic_demo">Synthetic demo</option></Select></Field>
          <Button variant="primary" form disabled={!check?.valid || !strategy.instrument || pvLoading} why={!strategy.instrument ? 'Enter a symbol.' : 'Fix the problems listed above first.'} onClick={runPreview}>{pvLoading ? 'Running…' : 'Preview'}</Button>
        </div>
        {pvLoading && <Skeleton h={200} />}
        {pvError && <Banner kind="error" title="Preview failed">{pvError}</Banner>}
        {preview && !pvLoading && <>
          {preview.synthetic && <SyntheticRibbon />}
          <div className="flex flex-wrap gap-x-8 gap-y-2 text-base13 text-body num">
            <span><strong>{preview.overview.n_trades}</strong> trades</span>
            <span>Return <strong>{preview.overview.total_return_pct == null ? 'n/a' : preview.overview.total_return_pct.toFixed(2) + '%'}</strong></span>
            <span>Win rate <strong>{preview.overview.win_rate_pct == null ? 'n/a' : preview.overview.win_rate_pct.toFixed(1) + '%'}</strong></span>
            <span>Max drawdown <strong>{preview.overview.max_drawdown_pct == null ? 'n/a' : preview.overview.max_drawdown_pct.toFixed(1) + '%'}</strong></span>
          </div>
          {[...preview.warnings, ...preview.notes, ...preview.data_quality_warnings].slice(0, 4).map((w: string, i: number) => <Banner key={i} kind="warn">{w}</Banner>)}
          <PriceChart run={preview} source={{ instrument: strategy.instrument, benchmark: strategy.benchmark, timeframe: strategy.timeframe ?? '1d', data: { ...data, refresh: false }, start: preview.start.slice(0, 10), end: preview.end.slice(0, 10) }} />
        </>}
      </div>
    </Card>
  );
}
