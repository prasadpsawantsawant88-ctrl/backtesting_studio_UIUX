// Run with Node 22.18+ using node --experimental-strip-types tests/signals.mjs
import assert from 'node:assert/strict';
import {evaluate,reverseSma,supported,barDate,missedEvents,entrySince} from '../lib/signals.ts';
import studio from '../public/studio.json' with {type:'json'};
assert.equal(barDate(4),'2020-01-10');
assert.equal(barDate(5),'2020-01-13');
const base={...studio.defs.sma_crossover,instrument:'EXAMPLE'};
assert.equal(supported({...base,mode:'long_short'}),false);
const a=evaluate(base,1000,1250);
const b=evaluate(reverseSma(base),1000,1250);
let buys=0,sells=0;
for(let i=1000;i<=1250;i++){
  const bar=b.bar(i),[slow,fast]=bar.values;
  assert.equal(bar.buy,slow.previous<=fast.previous&&slow.current>fast.current);
  assert.equal(bar.sell,slow.previous>=fast.previous&&slow.current<fast.current);
  assert.equal(bar.buy,a.bar(i).sell);
  assert.equal(bar.sell,a.bar(i).buy);
  buys+=Number(bar.buy);sells+=Number(bar.sell);
}
assert.ok(buys&&sells);
for(const preset of ['rsi_reversion','ema_crossover','macd_crossover']){
  const s={...studio.defs[preset],instrument:'EXAMPLE'};
  const v=evaluate(s,1000,1200).bar(1100);
  assert.ok(v.values.every(x=>Number.isFinite(x.current)&&Number.isFinite(x.previous)));
  assert.equal(v.buy,evaluate(s,1100,1100).bar(1100).buy);
}
// Missed events: only false-to-true transitions, strictly between the two closes.
const fake=(buys,sells=[])=>({bar:i=>({buy:buys.includes(i),sell:sells.includes(i)})});
const f=fake([3,4,5,9],[7,8]);
assert.deepEqual(missedEvents(f,1,9),[{day:3,kind:'entry'},{day:7,kind:'exit'}]);
assert.deepEqual(missedEvents(f,3,9),[{day:7,kind:'exit'}]);
assert.deepEqual(missedEvents(f,1,9,[3]),[{day:7,kind:'exit'}]);
assert.deepEqual(missedEvents(f,8,9),[]);
assert.equal(entrySince(f,5),3);
assert.equal(entrySince(f,9),9);
console.log('Indicator and crossover tests passed');

// Explanations quote the saved rule, its operator and both values.
const {conditionName,sentence,outcome,history,ruleText}=await import('../lib/signals.ts');
const series=evaluate(reverseSma(base),1000,1250);
let crossed=1000;while(!series.bar(crossed).sell)crossed++;
const why=series.explain('exit',crossed);
assert.equal(why.met,true);
assert.equal(conditionName(why.conditions[0]),'SMA 50 crosses below SMA 20');
assert.match(sentence(why.conditions[0],why.day),/^SMA 50 crossed below SMA 20 on /);
assert.equal(why.conditions[0].last,crossed);
assert.equal(outcome(why),'Exit rule met.');
const after=series.explain('exit',crossed+1);
assert.match(sentence(after.conditions[0],after.day),/did not cross below .* last crossed below on /);
const two={...base,entry_rules:{logic:'AND',conditions:[{left:{ind:'rsi',params:{period:14}},operator:'gte',right:{value:0}},{left:{ind:'rsi',params:{period:14}},operator:'gt',right:{value:100}}]}};
const both=evaluate(two,1000,1100).explain('entry',1100);
assert.equal(both.met,false);
assert.equal(outcome(both),'Entry rule not met: 1 of 2 conditions true, all are needed.');
assert.equal(evaluate({...two,entry_rules:{...two.entry_rules,logic:'OR'}},1000,1100).explain('entry',1100).met,true);
assert.equal(ruleText(two).entry,'RSI 14 ≥ 0 AND RSI 14 > 100');
assert.equal(ruleText({...base,mode:'long_short'}),null);
// History: newest first, with what still applies.
const h=history(fake([3,9],[5]),1,9);
assert.deepEqual(h.map(e=>[e.day,e.kind,e.status,e.reversed]),[[9,'entry','current',undefined],[5,'exit','past',undefined],[3,'entry','reversed',5]]);
assert.equal(history(fake([3],[5]),1,9,{exit:5})[0].status,'current');
const {freshness}=await import('../lib/freshness.ts');
assert.equal(freshness({dataDay:10,expectedDay:12,total:2,evaluated:2}).usable,false);
assert.equal(freshness({expectedDay:12,total:2,evaluated:2}).level,'missing');
assert.equal(freshness({dataDay:12,expectedDay:12,total:2,evaluated:1}).level,'incomplete');
assert.equal(freshness({dataDay:12,expectedDay:12,total:2,evaluated:0}).level,'failed');
console.log('Explanation, history and freshness tests passed');
