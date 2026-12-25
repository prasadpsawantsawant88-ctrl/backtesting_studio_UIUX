import assert from 'node:assert/strict';
import fs from 'node:fs';
import {applyFill,applyRemoveFill,fillError,overlaps,parseBook,serialise,totals} from '../lib/ledger.ts';
import {barDate,barOn,problem,demoCloses,evaluate} from '../lib/signals.ts';
const latest=barOn('2026-11-30',5000);
const at=d=>barOn(d,latest);
const sample=JSON.parse(fs.readFileSync(new URL('../public/sample0.json',import.meta.url))).strategy;
const strategy={...sample,instrument:'AAA.NS',timeframe:'1d',mode:'long_only',risk:{}};
assert.equal(problem(strategy),null);
const fresh=()=>({rows:[{id:'r1',strategy,since:at('2026-11-02'),trackedSince:at('2026-11-02'),seenDay:at('2026-11-04'),acked:[at('2026-11-03')]}],closed:[]});
const fill=(date,price,qty=10)=>({date,price,qty});

// Audit sequence: buy 10 Nov, sell 20 Nov, then a purchase dated 12 Nov must be refused.
const data=fresh(),row=data.rows[0];
applyFill(data,row,'buy',fill('2026-11-10',100),latest);
assert.match(fillError(data,row,'buy',fill('2026-11-11',100),latest),/already has an open holding/);
assert.match(fillError(data,row,'sell',fill('2026-11-09',115),latest),/before the purchase/);
assert.match(fillError(data,row,'sell',fill('2026-11-20',115,5),latest),/Partial sales/);
applyFill(data,row,'sell',fill('2026-11-20',115),latest);
assert.throws(()=>applyFill(data,row,'buy',fill('2026-11-12',100),latest),/dated 20 Nov 2026 or later/);
// Selling and buying again on the same day is allowed.
assert.equal(fillError(data,row,'buy',fill('2026-11-20',116),latest),null);
// A second tracked copy of the same rules cannot slip past the history.
assert.match(fillError(data,{...row,id:'other'},'buy',fill('2026-11-12',100),latest),/held until/);
for(const [bad,message] of [[fill('2026-11-21',1),/weekends/],[fill('2026-12-01',1),/after the latest close/],[fill('2026-02-30',1),/fill date/],[fill('2026-11-24',0),/above zero/],[fill('2026-11-24',NaN),/above zero/],[fill('2026-11-24',1,1.5),/whole number/],[fill('2026-11-24',1,-1),/whole number/]])
  assert.match(fillError(data,row,'buy',bad,latest),message);
assert.equal(totals([],data.closed).realised,150);

// Removing a mistaken purchase restores the watch state it replaced.
const d2=fresh(),r2=d2.rows[0],was=JSON.stringify([r2.since,r2.seenDay,r2.acked]);
applyFill(d2,r2,'buy',fill('2026-11-24',100),latest);
assert.equal(r2.since,at('2026-11-24'));
applyRemoveFill(d2,{id:'r1'},latest,'2026-11-30T00:00:00Z');
assert.equal(JSON.stringify([r2.since,r2.seenDay,r2.acked]),was);
assert.equal(r2.position,undefined);
assert.equal(d2.removed.length,1);
assert.ok(!('before' in d2.removed[0]));
// Older records without that state restart from today rather than inventing past signals.
const d3={rows:[{id:'r1',strategy,since:at('2026-11-10'),position:fill('2026-11-10',100)}],closed:[]};
applyRemoveFill(d3,{id:'r1'},latest,'x');
assert.equal(d3.rows[0].since,latest);
// Removing a sale reopens the holding, then the purchase can be removed back to the original state.
const d4=fresh(),r4=d4.rows[0];
applyFill(d4,r4,'buy',fill('2026-11-10',100),latest);
applyFill(d4,r4,'sell',fill('2026-11-20',115),latest);
applyRemoveFill(d4,{sale:0},latest,'x');
assert.equal(r4.position.date,'2026-11-10');
applyRemoveFill(d4,{id:'r1'},latest,'x');
assert.equal(r4.since,at('2026-11-02'));

// Overlaps already in storage are reported, not altered.
assert.equal(overlaps(data).length,0);
assert.match(overlaps({rows:[{id:'r1',strategy,since:1,position:fill('2026-11-12',100)}],closed:data.closed})[0],/falls inside/);

// Damaged records are set aside and written back unchanged.
const raw=JSON.stringify({rows:[{id:'r1',strategy,since:'bad'},{id:'r2'},null,{id:'r1',strategy,since:1}],closed:[{symbol:'A',name:'n',entry:fill('2026-11-10',1)}]});
const parsed=parseBook(raw,latest);
assert.equal(parsed.rows.length,1);
assert.equal(parsed.rows[0].since,latest);
assert.equal(parsed.unread.rows.length,3);
assert.equal(parsed.unread.closed.length,1);
assert.equal(JSON.parse(serialise(parsed)).rows.length,4);
assert.equal(JSON.parse(serialise(parsed)).closed.length,1);
for(const bad of ['{','[]','null','{"rows":1}'])assert.throws(()=>parseBook(bad,latest));

// Unsupported rules give a reason and never a signal.
const broken=edit=>{const s=structuredClone(strategy);edit(s);return problem(s)};
assert.match(broken(s=>s.entry_rules.conditions[0].left.ind='vwap'),/vwap/);
assert.match(broken(s=>delete s.entry_rules.conditions[0].left.params),/missing or invalid/);
assert.match(broken(s=>s.exit_rules.conditions[0].operator='toString'),/unsupported comparison/);
assert.match(broken(s=>delete s.exit_rules),/Exit rules are missing/);
assert.match(broken(s=>s.risk={stop_loss_pct:5}),/risk limits/);
assert.throws(()=>evaluate({...strategy,exit_rules:null},1,2));
assert.equal(demoCloses('AAA.NS',latest,latest)[0],evaluate(strategy,latest,latest).bar(latest).close);

// Totals: a holding without a price is left out of value, never treated as zero.
const t=totals([{qty:10,price:100,close:110},{qty:5,price:200}],[{entry:fill('2026-11-10',100),exit:fill('2026-11-20',90)}]);
assert.deepEqual([t.invested,t.value,t.open,t.openPct,t.realised,t.total,t.unpriced],[2000,1100,100,10,-100,0,1]);
assert.equal(totals([],[]).openPct,null);
console.log('Ledger tests passed');
