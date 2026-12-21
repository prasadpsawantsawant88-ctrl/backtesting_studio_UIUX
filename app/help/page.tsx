'use client';
import { Card, Section } from '@/components/ui';
import { GLOSSARY } from '@/lib/glossary';

const FAQ: [string, string][] = [
  ["What is the difference between saving, tracking and buying?", "Save keeps the rules in your library. Track follows a symbol on your dashboard. Mark as purchased records a simulated fill with a date, quantity and price. Only a confirmed purchase opens a position."],
  ["How current are these signals?", "Prices are synthetic. The preview advances on weekdays at 4 pm India time and ignores exchange holidays. Exit signals remain visible until you record a sale. No orders are placed."],
  ['When does a trade happen?', 'A rule is evaluated after a bar has closed. If it is true, the order is filled at the next bar\'s open. Nothing after that bar is visible when the decision is made, so there is no look-ahead.'],
  ['What is a crossover?', 'An event. "A crosses above B" is true only on the bar where A moves from at-or-below B to above it, not on every bar where A stays above.'],
  ['What does a percentage rule compare with?', 'You must pick a reference: the same series N bars ago, the highest or lowest of the previous N bars, or your entry price (exit rules only). Nothing is assumed.'],
  ['Why are some metrics "n/a"?', 'They cannot be computed, for example a Sharpe ratio with no trades. n/a is not zero; hover the question mark for the reason.'],
  ['What do Exploratory, Training, Validation and Final test mean?', 'Exploratory is one run over one period. In the split mode, Training is for building rules, Validation for one check of fixed rules, and the Final test should be looked at once, at the end.'],
  ['What is not modelled?', 'Tick-level execution, partial fills, liquidity limits, taxes beyond the cost rate you enter, margin interest and margin calls, and fractional shares. Stops are checked against bar high and low, and if a bar could hit both stop and target the stop is assumed first.'],
  ['Is this advice?', 'No. It is a research tool. A historical simulation is not a forecast and no profit is implied.'],
];
export default function Help() {
  return (
    <Card><div className="p-4 lg:pl-[22px] lg:pr-[56px] grid gap-6 max-w-[860px]">
      <div><Section title="Common questions" /><div className="grid gap-4">{FAQ.map(([q, a]) => <div key={q}><h3 className="font-semibold">{q}</h3><p className="text-body">{a}</p></div>)}</div></div>
      <div><Section title="Glossary" /><dl className="grid gap-3">{Object.entries(GLOSSARY).map(([k, v]) => <div key={k}><dt className="font-semibold">{k}</dt><dd className="text-body">{v}</dd></div>)}</dl></div>
    </div></Card>
  );
}
