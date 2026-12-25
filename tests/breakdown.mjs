// The overview steps must add up to the reported net result for every sample window.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pnlBreakdown} from '../lib/analytics.ts';
for(let i=0;i<5;i++)for(const run of JSON.parse(fs.readFileSync(new URL(`../public/sample${i}.json`,import.meta.url))).runs){
  const {rows,net}=pnlBreakdown(run.trades);
  assert.ok(Math.abs(rows.reduce((s,r)=>s+r.amount,0)-net)<0.01,`sample${i} ${run.label}`);
  assert.ok(Math.abs(net-run.overview.net_pnl)<1,`sample${i} ${run.label} net`);
}
console.log('Breakdown totals tests passed');
