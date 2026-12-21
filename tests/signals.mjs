// Run with Node 22.18+ using node --experimental-strip-types tests/signals.mjs
import assert from 'node:assert/strict';
import {evaluate,reverseSma,supported,barDate} from '../lib/signals.ts';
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
console.log('Indicator and crossover tests passed');
