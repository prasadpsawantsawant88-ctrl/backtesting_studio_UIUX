'use client';
import { useMemo } from 'react';
import { ChartFrame, Plot, lineTrace, useTokens } from '../Plot';
import { Banner, Help, Section, StatBlock, Unavailable } from '../ui';
import { DataTable } from '../DataTable';
import { GLOSSARY, naReason } from '@/lib/glossary';
import { inr, rate, ratio, ret, signClass } from '@/lib/format';
import { rolling } from '@/lib/analytics';
import type { Run } from '@/lib/types';

export function RiskTab({ run }: { run: Run }) {
  const t = useTokens(); const r = run.risk, ns = run.native_stats, nTr = ns['# Trades'] ?? 0;
  const vol = useMemo(() => rolling(run, 20, 'vol'), [run]); const sh = useMemo(() => rolling(run, 60, 'sharpe'), [run]);
  const na = (label: string) => <Unavailable reason={naReason(label, nTr)} />;
  return (
    <div className="px-4 lg:pl-[50px] lg:pr-[22px] py-6">
      <Section title="Risk analysis" />
      <Banner kind="info">These are measurements of this historical simulation. They are not forecasts, and they do not bound future losses.</Banner>
      {!r.available ? <p className="mt-4 text-body">Too few equity observations to estimate risk.</p> : <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6 mt-6">
        <StatBlock label="Annualised volatility" value={rate(r.annualized_volatility_pct)} tip="Standard deviation of daily equity returns times the square root of 252, in percent." />
        <StatBlock label="Downside deviation" value={rate(r.downside_deviation_pct)} tip="Root mean square of negative daily returns, annualised, in percent." />
        <StatBlock label="Worst day" value={ret(r.worst_day_pct)} tone={signClass(r.worst_day_pct)} /><StatBlock label="Best day" value={ret(r.best_day_pct)} tone={signClass(r.best_day_pct)} />
        <StatBlock label="Sharpe Ratio" tip={GLOSSARY['Sharpe Ratio']} value={ns['Sharpe Ratio'] == null ? na('Sharpe Ratio') : ratio(ns['Sharpe Ratio'])} />
        <StatBlock label="Sortino Ratio" tip={GLOSSARY['Sortino Ratio']} value={ns['Sortino Ratio'] == null ? na('Sortino Ratio') : ratio(ns['Sortino Ratio'])} />
        <StatBlock label="Calmar Ratio" tip={GLOSSARY['Calmar Ratio']} value={ns['Calmar Ratio'] == null ? na('Calmar Ratio') : ratio(ns['Calmar Ratio'])} />
        <StatBlock label="Max. Drawdown [%]" tip={GLOSSARY['Max. Drawdown [%]']} value={ret(ns['Max. Drawdown [%]'])} tone={signClass(ns['Max. Drawdown [%]'])} />
        <StatBlock label="Daily VaR 95%" tip="The daily return that was exceeded on 5% of days (historical, equity returns)." value={r.var_95_daily_pct == null ? <Unavailable reason={r.tail_note ?? 'Not available.'} /> : ret(r.var_95_daily_pct)} />
        <StatBlock label="Daily CVaR 95%" tip="Average daily return on the worst 5% of days." value={r.cvar_95_daily_pct == null ? <Unavailable reason={r.tail_note ?? 'Not available.'} /> : ret(r.cvar_95_daily_pct)} />
        <StatBlock label="Exposure" tip={GLOSSARY['Exposure Time [%]']} value={r.exposure_pct == null ? 'n/a' : rate(r.exposure_pct)} />
        <StatBlock label="Average position" value={r.avg_position_value_inr == null ? <Unavailable reason="No trades." /> : inr(r.avg_position_value_inr)} />
        <StatBlock label="Turnover" tip="Total traded value (entries and exits) divided by average equity." value={r.turnover_x_avg_equity == null ? <Unavailable reason="No trades." /> : ratio(r.turnover_x_avg_equity) + 'x'} />
      </div>}
      <div className="grid gap-8 lg:grid-cols-2 mt-8">
        <div><h3 className="text-section font-semibold text-text mb-1">Rolling volatility (20 bars, annualised)</h3>
          <ChartFrame columns={['Date', 'Volatility %']} rows={vol.x.map((x, i) => [x, vol.y[i].toFixed(2)])} caption="Rolling volatility"><Plot height={260} data={t.grid ? [lineTrace(vol.x, vol.y, t.blue, { hover: '%{y:.1f}%' })] : []} layout={{ yaxis: { ticksuffix: '%' } }} /></ChartFrame></div>
        <div><h3 className="text-section font-semibold text-text mb-1">Rolling Sharpe (60 bars)</h3>
          <ChartFrame columns={['Date', 'Sharpe']} rows={sh.x.map((x, i) => [x, Number.isFinite(sh.y[i]) ? sh.y[i].toFixed(2) : 'n/a'])} caption="Rolling Sharpe"><Plot height={260} data={t.grid ? [lineTrace(sh.x, sh.y, t.plum, { hover: '%{y:.2f}' })] : []} layout={{ shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 0, y1: 0, line: { color: t.muted, width: 1, dash: 'dot' } }] }} /></ChartFrame></div>
      </div>
      <h3 className="text-section font-semibold text-text mt-8 mb-1">Sensitivity to trading costs<Help text="Re-runs the same strategy with commission and slippage multiplied. A strategy that only works at zero cost is fragile." /></h3>
      <DataTable caption="Cost sensitivity" pageSizes={[25]} dense rows={run.cost_sensitivity}
        cols={[{ key: 'cost_multiplier', label: 'Cost multiple', render: c => `${c.cost_multiplier}x` }, { key: 'commission_rate', label: 'Commission / side', align: 'right', render: c => rate((c.commission_rate ?? 0) * 100) }, { key: 'slippage_rate', label: 'Slippage / side', align: 'right', render: c => rate((c.slippage_rate ?? 0) * 100) },
          { key: 'return_pct', label: 'Return', align: 'right', render: c => (c.error ? c.error : <span className={signClass(c.return_pct)}>{ret(c.return_pct)}</span>) }, { key: 'sharpe', label: 'Sharpe', align: 'right', render: c => ratio(c.sharpe) }, { key: 'final_equity', label: 'Final equity', align: 'right', render: c => inr(c.final_equity) }, { key: 'n_trades', label: 'Trades', align: 'right' }]} />
    </div>
  );
}
