'use client';
import {describe,ruleErrors,starter} from '@/lib/ruleSummary';
import {supported,evaluate,barDate,latestBar} from '@/lib/signals';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Banner, Button, Card, Field, Input, Section, Select, Skeleton, SyntheticRibbon, Loading } from '@/components/ui';
import { PriceChart } from '@/components/PriceChart';
import { RuleBuilder } from '@/components/RuleBuilder';
import { api } from '@/lib/api';
import { useApp } from '@/lib/state';

const GROUPS = [['entry_rules', 'Entry'], ['exit_rules', 'Exit'], ['short_entry_rules', 'Short entry'], ['short_exit_rules', 'Short exit']];
const emptyGroup = (logic: string) => ({ logic, conditions: [] });

export default function Builder() {
  const { strategy, setStrategy, setAsset, ready, toast, data, setData } = useApp();
  const [preview, setPreview] = useState<any>(null); const [pvLoading, setPvLoading] = useState(false); const [pvError, setPvError] = useState<string | null>(null);
  const [tab, setTab] = useState('entry_rules');
  const [saved,setSaved]=useState('');
  const [previous,setPrevious]=useState<typeof strategy|null>(null);
  const [kind,setKind]=useState('reverse');
  const [showJson, setShowJson] = useState(false);
  const long_short = strategy.mode === 'long_short';
  const set = (patch: Record<string, any>) => setStrategy(s => ({ ...s, ...patch, preset: s.preset ? s.preset : null }));
  const setNested = (key: string, patch: Record<string, any>) => setStrategy(s => ({ ...s, [key]: { ...(s[key] ?? {}), ...patch } }));
  const num = (v: string) => (v === '' ? null : +v);

  const groups=GROUPS.filter(([key])=>long_short||!key.startsWith('short'));
  const summary=groups.map(([key,label])=>({
    key,label,rule:describe(strategy[key]??emptyGroup('AND'))
  }));
  const description=summary.map(x=>x.rule==='No conditions'?x.label+' has no conditions':x.label+' when '+x.rule).join('. ');
  const check=useMemo(()=>{
    const errors:string[]=[];
    if(!strategy.name?.trim()) errors.push('Enter a strategy name.');
    if(!(strategy.initial_capital>0)) errors.push('Initial capital must be positive.');
    for(const [key,label] of GROUPS){
      if(!long_short&&key.startsWith('short'))continue;
      const g=strategy[key];
      if(g?.conditions?.length) errors.push(...ruleErrors(g,key));
      else if(key==='entry_rules'&&!(long_short&&strategy.short_entry_rules?.conditions?.length))errors.push('Add an entry condition.');
      else if(key.includes('exit')&&strategy[key.replace('exit','entry')]?.conditions?.length&&
        !['stop_loss_pct','take_profit_pct','max_holding_bars','trailing_stop_pct'].some(k=>strategy.risk?.[k]>0))
          errors.push('Add an '+label.toLowerCase()+' condition or a risk limit.');
    }
    return {errors,valid:errors.length===0};
  },[strategy,long_short]);
  useEffect(()=>{
    setSaved('');setPreview(null);
    if(ready&&strategy.entry_rules&&strategy.description!==description)
      setStrategy(s=>({...s,description}));
  },[strategy,description,ready,setStrategy]);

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
  if (!ready || !strategy.entry_rules) return <Loading label="Loading…" className="p-6 text-body" />;
  const tabs = GROUPS.filter(([k]) => long_short || !k.startsWith('short')).map(([id, label]) => ({ id, label }));
  const group = strategy[tab] ?? emptyGroup(tab.includes('exit') ? 'OR' : 'AND');
  const daily=supported(strategy)&&(strategy.timeframe??'1d')==='1d';
  const day=latestBar();
  const reading=daily&&strategy.instrument&&check.valid?evaluate(strategy,day,day).bar(day):null;
  const save = async () => {
    try { const {sourceRun,scanSnapshot,...definition}=strategy; const r = await api('/api/strategies', { method: 'POST', body: {...definition,description} }); setSaved(r.name+" · v"+r.version); toast(`Saved "${r.name}" as version ${r.version}.`); }
    catch (e: any) { toast(`Not saved: ${e.message}`, 'error'); }
  };
  return (
    <Card>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="p-4 lg:p-6 grid grid-cols-1 gap-5 content-start">
          <div className="flex flex-wrap gap-2 items-start justify-between"><Section title="1. Set up your strategy" /><Link className="text-primary underline text-base13" href="/library/">Back to library</Link></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Symbol"><Input placeholder="RELIANCE.NS" value={strategy.instrument??''} onChange={e=>{setAsset(null);set({instrument:e.target.value.trim().toUpperCase()})}}/></Field>
            <Field label="Strategy name"><Input value={strategy.name ?? ''} onChange={e => set({ name: e.target.value })} /></Field>
          <Field label="Bar size"><Select value={strategy.timeframe ?? '1d'} onChange={e => setStrategy(s => ({ ...s, timeframe: e.target.value }))}><option value="1m">1 minute</option><option value="5m">5 minutes</option><option value="15m">15 minutes</option><option value="30m">30 minutes</option><option value="1h">Hourly</option><option value="1d">Daily</option><option value="1wk">Weekly</option><option value="1mo">Monthly</option></Select></Field>
            <Field label="Direction"><Select value={strategy.mode} onChange={e => { const m = e.target.value; setStrategy(s => ({ ...s, mode: m, ...(m === 'long_short' ? { short_entry_rules: s.short_entry_rules ?? emptyGroup('AND'), short_exit_rules: s.short_exit_rules ?? emptyGroup('OR') } : { short_entry_rules: null, short_exit_rules: null }) })); if (m !== 'long_short' && tab.startsWith('short')) setTab('entry_rules'); }}>
              <option value="long_only">Long only</option><option value="long_short">Long and short</option></Select></Field>
            <Field label="Benchmark (optional)"><Input value={strategy.benchmark ?? ''} placeholder="e.g. ^NSEI" onChange={e => set({ benchmark: e.target.value || null })} /></Field>
          </div>
          <div className="grid grid-cols-1 gap-3">
            <Section title="2. Define your rules" />
            <div className="p-3 bg-canvas border border-line grid grid-cols-1 gap-2">
              <Field label="Paired entry and exit rules">
                <Select value={kind} onChange={e=>setKind(e.target.value)}>
                  <option value="reverse">SMA 50 crosses above 20</option>
                  <option value="sma">SMA 20 crosses above 50</option>
                  <option value="ema">EMA 20 crosses above 50</option>
                  <option value="rsi">RSI 14 below 30</option>
                </Select>
              </Field>
              <p className="text-base13">Buy when {describe(starter(kind).entry_rules)}. Sell when {describe(starter(kind).exit_rules)}.</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={()=>{setPrevious(strategy);setStrategy(s=>({...s,...starter(kind)}));setTab('entry_rules')}}>Replace long rules</Button>
                {previous&&<Button onClick={()=>{setStrategy(s=>({...s,entry_rules:previous.entry_rules,exit_rules:previous.exit_rules,preset:previous.preset}));setPrevious(null)}}>Undo replacement</Button>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Edit rules">
              {tabs.map(({id,label})=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}
                className={'border px-4 py-2 rounded-lg text-base13 font-semibold '+(tab===id?'bg-primary text-[var(--on-primary)] border-primary':'border-line')}>
                {label} · {strategy[id]?.conditions?.length??0}{rowErrors[id]?' !':''}
              </button>)}
            </div>
            <p className="text-base13 text-muted">{tab==='entry_rules'?'Buy when these conditions are met at the close.':tab==='exit_rules'?'Sell when these conditions are met at the close.':'Check these conditions at the close.'} The simulation fills orders at the next open.</p>
            {tab === 'exit_rules' && <p className="text-chip text-muted mb-2">If an entry and an exit rule are true on the same bar, the exit wins. Stop-loss and take-profit below also close the trade.</p>}
            <RuleBuilder group={group} isEntry={tab.includes('entry')} errors={rowErrors[tab] ?? {}} onChange={g => setStrategy(s => ({ ...s, [tab]: g, preset: null }))} />
          </div>
          <details>
            <summary className="cursor-pointer font-semibold mb-3">Position size, risk limits and costs</summary>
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
          </details>
        </div>
        <aside className="p-4 lg:pr-[22px] border-t lg:border-t-0 lg:border-l border-line grid grid-cols-1 gap-4 content-start" aria-label="Plain-English preview">
          <Section title="3. Review and save" />
          <div className="grid gap-3" aria-live="polite">
            {summary.map(({key,label,rule})=>
              <button key={key} className={'p-3 text-left border-l-4 bg-canvas '+(key.includes('exit')?'border-loss':'border-gain')} onClick={()=>{
                setTab(key);document.querySelector('[aria-label="Edit rules"]')?.scrollIntoView({block:'center'});
              }}>
                <span className="text-chip text-primary font-semibold">{label} · Edit</span>
                <span className="block mt-1">{rule}</span>
              </button>)}
            <p className="text-base13">{strategy.instrument||'Choose a symbol before running'} · {strategy.timeframe??'1d'} · {strategy.position_sizing?.value} {strategy.position_sizing?.method?.replaceAll('_',' ')}</p>
            {Object.entries(strategy.risk??{}).map(([key,value])=>value?<p key={key} className="text-base13">{key.replaceAll('_',' ')} · {String(value)}</p>:null)}
            {generalErrors.map(e=><Banner key={e} kind="error">{e}</Banner>)}
            {Object.keys(rowErrors).map(key=><button className="text-loss text-left underline" key={key} onClick={()=>setTab(key)}>Check {key.replaceAll('_',' ')}</button>)}
            {check.valid&&<p className="text-base13 text-muted">{daily?'Compatible with daily signal tracking.':'Preview only. Daily tracking supports simple long-only SMA, EMA, RSI and MACD rules without extra risk limits.'}</p>}
          </div>
          {reading&&<section className="p-3 border border-line text-base13 grid gap-2">
            <h3 className="font-semibold">Simulated closes · {strategy.instrument}</h3>
            <table className="w-full table-fixed num">
              <thead className="text-muted text-chip"><tr>
                <th className="text-left">Indicator</th><th className="text-right">{barDate(day-1)}</th><th className="text-right">{barDate(day)}</th>
              </tr></thead>
              <tbody>{reading.values.map(v=><tr key={v.name} className="border-t border-line">
                <th scope="row" className="text-left py-2 font-normal break-words">{v.name}</th>
                <td className="text-right">{v.previous.toFixed(2)}</td>
                <td className="text-right font-semibold">{v.current.toFixed(2)}</td>
              </tr>)}</tbody>
            </table>
            <p>{reading.sell?(reading.buy?'Both rules matched. Exit takes priority.':'Exit rule matched.'):(reading.buy?'Entry rule matched.':'Neither rule matched.')}</p>
          </section>}
          {saved&&<p role="status">Saved {saved} · <Link className="text-primary underline" href="/library/">Open library</Link></p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!check?.valid} why="Fix the problems listed above first." onClick={save}>Save strategy</Button>
            <Link href={strategy.instrument?'/new/#review':'/new/#asset'} onClick={e=>{if(!check?.valid)e.preventDefault()}}><Button disabled={!check?.valid} why="Fix the problems listed above first.">Set up backtest</Button></Link>
            <Button variant="ghost" onClick={() => setShowJson(v => !v)} aria-pressed={showJson}>{showJson ? 'Hide JSON' : 'View JSON'}</Button>
            {check&&!check.valid&&<p className="m-0 basis-full text-chip text-muted">Fix the problems listed above to save or set up a backtest.</p>}
          </div>
          {showJson && <pre className="font-mono text-code bg-canvas border border-line p-3 overflow-auto max-h-[420px]">{JSON.stringify(strategy, null, 2)}</pre>}
        </aside>
      </div>
      <div className="border-t border-line p-4 lg:pl-[22px] lg:pr-[22px] grid grid-cols-1 gap-3">
        <Section title="Preview on chart" />
        <p className="text-chip text-muted -mt-2">Synthetic sample only. The chart replays example trades and does not calculate your edited conditions.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <Field label="Backtest start"><Input type="date" value={data.start} onChange={e => setData({ start: e.target.value })} /></Field>
          <Field label="Backtest end"><Input type="date" value={data.end} onChange={e => setData({ end: e.target.value })} /></Field>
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
