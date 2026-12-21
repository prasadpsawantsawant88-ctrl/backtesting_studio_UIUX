'use client';
import { Section, Help, Unavailable, Banner } from '../ui';
import { GLOSSARY, naReason } from '@/lib/glossary';
import { inr, nativeValue, ratio, rate, intFmt } from '@/lib/format';
import type { Result, Run } from '@/lib/types';

export function StatsTab({ result, run }: { result: Result; run: Run }) {
  const ns = run.native_stats, nTr = ns['# Trades'] ?? 0, ta = run.trade_analysis, rk = run.risk, o = run.overview;
  const extra: [string, string, string?][] = [
    ['Buy and hold, executable (same costs) [%]', ratio(o.buy_hold_return_executable_pct) + '%', 'Buy at the first open, hold to the end, using the same commission and slippage as the strategy.'],
    ['Net P&L', inr(o.net_pnl, 2)],
    ['Total commission', ta.available ? inr(ta.total_fees_inr, 2) : 'n/a'], ['Total slippage cost', ta.available ? inr(ta.total_slippage_cost_inr, 2) : 'n/a', 'Estimated from the configured slippage rate applied to each fill.'],
    ['Annualised volatility of equity [%]', rk.available ? rate(rk.annualized_volatility_pct) : 'n/a'], ['Downside deviation [%]', rk.available ? rate(rk.downside_deviation_pct) : 'n/a'],
    ['Average position value', rk.avg_position_value_inr != null ? inr(rk.avg_position_value_inr, 0) : 'n/a'], ['Turnover (x average equity)', rk.turnover_x_avg_equity != null ? ratio(rk.turnover_x_avg_equity) : 'n/a'],
    ['Max consecutive wins / losses', ta.available ? `${ta.max_consecutive_wins} / ${ta.max_consecutive_losses}` : 'n/a'],
    ['Indicator warm-up (bars)', intFmt(run.warmup_bars)],
  ];
  return (
    <div className="px-4 lg:pl-[50px] lg:pr-[22px] py-6">
      <Section title="Full native statistics" />
      <p className="text-body mb-3">Every field returned by backtesting.py {result.engine['backtesting.py']}, with its original label. Native labels show a dollar sign for money; values here are in {result.strategy.currency}.</p>
      <div className="border border-line overflow-auto"><table className="w-full text-[13px]"><caption className="sr-only">Native backtesting.py statistics</caption>
        <thead><tr><th scope="col" className="text-left px-3 h-9 border-b border-line font-semibold">Metric</th><th scope="col" className="text-right px-3 h-9 border-b border-line font-semibold">Value</th></tr></thead>
        <tbody>{Object.entries(ns).map(([k, v]) => (
          <tr key={k} className="hover:bg-canvas"><th scope="row" className="text-left font-normal px-3 h-9 border-b border-line whitespace-nowrap">{k}{GLOSSARY[k] && <Help text={GLOSSARY[k]} />}</th>
            <td className="text-right px-3 h-9 border-b border-line num whitespace-nowrap">{v == null ? <Unavailable reason={naReason(k, nTr)} /> : nativeValue(k, v)}</td></tr>))}</tbody></table></div>
      <h3 className="text-section font-semibold text-text mt-8 mb-1">Additional analytics</h3>
      <p className="text-body mb-3">Added by this application. These are not part of the backtesting.py statistics object.</p>
      <div className="border border-line"><table className="w-full text-[13px]"><tbody>{extra.map(([k, v, tip]) => <tr key={k}><th scope="row" className="text-left font-normal px-3 h-9 border-b border-line">{k}{tip && <Help text={tip} />}</th><td className="text-right px-3 h-9 border-b border-line num">{v}</td></tr>)}</tbody></table></div>
      {run.notes.length > 0 && <div className="mt-4 grid gap-2">{run.notes.map(n => <Banner key={n} kind="info">{n}</Banner>)}</div>}
    </div>
  );
}
