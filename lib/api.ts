import {workspace} from "@/lib/workspace";
import {barDate,latestBar,evaluate,reverseSma,supported} from './signals';
// Browser-only adapter. Keep sample price series out of workspace.
type Item = Record<string, any>;
const cache = new Map<string, Promise<any>>();
function fixture(name: string) {
  if (!cache.has(name))
    cache.set(
      name,
      fetch('/' + name + '.json').then((r) => {
        if (!r.ok) throw Error('Missing preview data');
        return r.json();
      }),
    );
  return cache.get(name)!;
}
const now = () => new Date().toISOString();
const uid = () => Math.random().toString(36).slice(2, 11);
function read(key: string, fallback: any = []) {
  const raw = workspace.getItem('preview.' + key);
  if (raw == null) return fallback;
  try {
    const value = JSON.parse(raw) ?? fallback;
    if (Array.isArray(fallback) && !Array.isArray(value)) throw Error('Not a list');
    return Array.isArray(value) ? value.filter(Boolean) : value;
  } catch {
    // Keep the unreadable text so nothing is lost when this list is next saved.
    workspace.setItem('preview.' + key + '.unreadable', raw);
    return fallback;
  }
}
function save(key: string, value: any) {
  workspace.setItem('preview.' + key, JSON.stringify(value));
  return value;
}
const samples = [
  'sma_crossover',
  'ema_crossover',
  'rsi_reversion',
  'macd_crossover',
];
function ticket(strategy: Item, split = false, seed = -1) {
  const sample = split
    ? 4
    : seed >= 0
      ? seed
      : Math.max(0, samples.indexOf(strategy.preset));
  return {
    id: uid(),
    created_at: now(),
    name: strategy.name,
    instrument: strategy.instrument,
    status: 'done',
    sample,
    strategy,
  };
}
async function result(t: Item) {
  if (!t) throw Error('This example is no longer saved in this browser.');
  const r = await fixture('sample' + t.sample);
  return {
    ...r,
    request:t.request??r.request,
    id: t.id,
    signalDay:t.signalDay,
    created_at: t.created_at,
    strategy: t.strategy,
    description: t.strategy.description,
    strategy_warnings: [
      `Sample replay · ${r.runs[0].overview.instrument} · ${r.runs[0].overview.strategy}. Figures and trades come from this example. Changing settings does not recalculate them.`,
    ],
    runs: r.runs.map((w: Item) => ({
      ...w,
      native_html_path: '/chart' + t.sample + '/native_' + w.label + '.html',
      overview: { ...w.overview, strategy: t.name, instrument: t.instrument },
    })),
  };
}
function metrics(w: Item) {
  const n = w.native_stats;
  return {
    ...w.overview,
    window: w.label,
    profit_factor: n['Profit Factor'],
    win_rate_pct: n['Win Rate [%]'],
    exposure_pct: n['Exposure Time [%]'],
    fees_inr: w.trade_analysis.total_fees_inr,
    buy_hold_executable_pct: w.overview.buy_hold_return_executable_pct,
    return_at_2x_costs_pct: w.cost_sensitivity.find(
      (x: Item) => x.cost_multiplier === 2,
    )?.return_pct,
  };
}
const charges = (r: Item) => ({
  commission_rate: r.assumptions.commission_rate_per_side,
  slippage_rate: r.assumptions.slippage_rate_per_side,
});
function status(t: Item): Item {
  if (!t) throw Error('Preview unavailable in this browser.');
  const active = t.until > Date.now() && t.status !== 'cancelled';
  return {
    ...t,
    status: active ? 'running' : t.status,
    progress: active ? 50 : 100,
    message: active
      ? 'Loading synthetic example…'
      : t.status === 'cancelled'
        ? 'Cancelled'
        : 'Sample complete',
  };
}
async function handle(path: string, method: string, b: Item) {
  const u = new URL(path, location.origin),
    q = u.searchParams;
  const [, , area, id, action, sub] = u.pathname
    .split('/')
    .map(decodeURIComponent);
  const d = await fixture('studio');
  const saved: Item[] = read('strategies');
  let runs: Item[] = read('runs', null);
  if (!runs) {
    const initial = await Promise.all(
      samples.map(async (_, i) => {
        const r = await fixture('sample' + i);
        return {
          ...ticket(r.strategy, false, i),
          id: r.id,
          created_at: r.created_at,
        };
      }),
    );
    runs = read('runs', null) ?? save('runs', initial);
  }
  const byId = (key: string) => runs.find((t) => t.id === key);
  switch (area) {
    case 'settings':
      return d.settings;
    case 'watchlist': {
      const list: string[] = read('watch', [
        'RELIANCE.NS',
        'TCS.NS',
        'INFY.NS',
      ]);
      if (!id) return list;
      return save(
        'watch',
        method === 'DELETE'
          ? list.filter((x) => x !== id)
          : Array.from(new Set([...list, id.toUpperCase()])),
      );
    }
    case 'assets':
      if (id === 'search')
        return {
          facets: {
            type: Array.from(new Set(d.assets.map((a: Item) => a.type))),
          },
          results: d.assets
            .filter(
              (a: Item) =>
                (a.symbol + ' ' + a.name)
                  .toLowerCase()
                  .includes((q.get('q') || '').toLowerCase()) &&
                (!q.get('type') || a.type === q.get('type')),
            )
            .slice(0, 100),
          live_error:
            q.get('live') === 'true'
              ? 'Preview uses the built-in catalogue.'
              : null,
        };
      return { ...d.history, meta: { ...d.history.meta, symbol: id } };
    case 'indicators': {
      if (id === 'catalog') return d.catalog;
      const { name, params } = b.indicator,
        spec = d.catalog.find((a: Item) => a.name === name);
      const price = (await fixture('sample0')).runs[0].price;
      const n = Math.max(1, Math.round(params.period || 14));
      return {
        name,
        label: name + ' (sample)',
        overlay: spec?.overlay,
        x: price.map((a: Item) => a.date),
        y: price.map((a: Item, i: number) =>
          i < n - 1
            ? null
            : spec?.overlay
              ? price
                  .slice(i - n + 1, i + 1)
                  .reduce((s: number, v: Item) => s + v.close, 0) / n
              : 50 + 30 * Math.sin(i / n),
        ),
      };
    }
    case 'strategies': {
      if (id === 'presets') return d.presets;
      if (id === 'from-preset') {
        const strategy = structuredClone(d.defs[b.preset]);
        for (const [key, value] of Object.entries(b.params || {}))
          for (const p of d.maps[b.preset]?.[key] || []) {
            const parent = p
              .slice(0, -1)
              .reduce((o: any, k: string) => o[k], strategy);
            parent[p[p.length - 1]] = value;
          }
        return { strategy };
      }
      if (id === 'validate') {
        const s = b.strategy,
          errors = [];
        if (!s.name?.trim()) errors.push('Enter a strategy name.');
        if (
          !s.entry_rules?.conditions?.length &&
          !s.short_entry_rules?.conditions?.length
        )
          errors.push('Add an entry rule.');
        if (!(s.initial_capital > 0))
          errors.push('Initial capital must be positive.');
        return {
          valid: !errors.length,
          errors,
          warnings: ['Preview checks only the basic fields.'],
          description: s.description,
        };
      }
      if (id === 'preview')
        return {
          ...(await result(ticket(b.strategy))).runs[0],
          synthetic: true,
          data_quality_warnings: [],
        };
      if (id) return saved.find((s) => s.id === Number(id));
      if (method === 'GET') return saved;
      const item = {
        id: Date.now(),
        name: b.name,
        version: 1 + saved.filter((s) => s.name === b.name).length,
        created_at: now(),
        definition: b,
      };
      save('strategies', [item, ...saved]);
      return item;
    }
    case 'backtests': {
      if (method === 'DELETE') {
        if (!id) {
          save('batches', []);
          save('universes', []);
        }
        save('runs', id ? runs.filter((t) => t.id !== id) : []);
        return { deleted: id ? 1 : runs.length };
      }
      if (id === 'compare')
        return {
          rows: (
            await Promise.all(
              b.ids.map(async (key: string) => {
                const r = await result(byId(key)!);
                return r.runs.map((w: Item) => ({
                  ...metrics(w),
                  id: key,
                  evaluation: r.evaluation.mode,
                  ...charges(r),
                }));
              }),
            )
          ).flat(),
        };
      if (id === 'batch') {
        const jobs = b.items.map((i: Item) =>
          ticket(
            {
              ...b.base,
              ...(i.preset
                ? d.defs[i.preset]
                : saved.find((s) => s.id === i.saved_id)?.definition),
              instrument: b.base.instrument,
              benchmark:b.base.benchmark,timeframe:b.base.timeframe,initial_capital:b.base.initial_capital,
              costs:b.base.costs,position_sizing:b.base.position_sizing,leverage:b.base.leverage,
            },
            b.evaluation.mode === 'split',
          ),
        );
        for(const job of jobs) job.request={data:b.data,evaluation:b.evaluation};
        const batch = {
          id: uid(),
          status: 'done',
          until: Date.now() + 1800,
          synthetic: true,
          data: b.data,
          evaluation: b.evaluation,
          instrument: b.base.instrument,
          setup:{strategy:b.base,picked:b.items.map((i:Item)=>i.preset?'p:'+i.preset:'s:'+i.saved_id)},
          ids: jobs.map((t: Item) => t.id),
        };
        save('runs', [...jobs, ...runs]);
        save('batches', [batch, ...read('batches')]);
        return batch;
      }
      if (!id && method === 'GET') return runs.map(status);
      if (!id) {
        const t = {
          ...ticket(b.strategy, b.evaluation.mode === 'split'),
          request:{data:b.data,evaluation:b.evaluation},
          until: Date.now() + 1800,
        };
        save('runs', [t, ...runs]);
        return t;
      }
      const t = byId(id);
      if (action === 'cancel' && t) {
        t.status = 'cancelled';
        save('runs', runs);
      }
      return action === 'results' ? result(t!) : status(t!);
    }
    case 'batches': {
      const list = read('batches');
      if (!id) return list.map((batch:Item)=>({
        ...status(batch),count:batch.ids.filter(byId).length,
        date:batch.ids.map(byId).find(Boolean)?.created_at
      })).filter((batch:Item)=>batch.count>0);
      const batch = list.find((t: Item) => t.id === id);
      if (action === 'cancel') {
        batch.status = 'cancelled';
        save('batches', list);
        for (const t of runs)
          if (batch.ids.includes(t.id)) t.status = 'cancelled';
        save('runs', runs);
      }
      const s = status(batch);
      const items = await Promise.all(
        s.ids
          .map(byId)
          .filter(Boolean)
          .map(async (t: Item) => {
            const r = await result(t);
            return {
              ...t,
              section:
                d.presets.find((p: Item) => p.id === t.strategy.preset)
                  ?.section || 'Saved',
              windows: Object.fromEntries(
                r.runs.map((w: Item) => [w.label, { ...metrics(w), ...charges(r) }]),
              ),
            };
          }),
      );
      return { ...s, items };
    }
    case 'universe':
      return universe(d, id, action, sub, b, q, runs, saved);
  }
  throw Error('This feature requires the full application.');
}
export async function api<T = any>(
  path: string,
  opts?: { method?: string; body?: unknown },
): Promise<T> {
  return handle(path, opts?.method || 'GET', opts?.body ?? {}) as Promise<T>;
}
export const downloadUrl = (
  id: string,
  format: string,
  run?: string,
  file?: string,
) =>
  '/api/reports/' + id + '/download?format=' + format + '&run=' + (run || '');

async function universe(
  d: Item,
  id: string,
  key: string,
  action: string,
  b: Item,
  q: URLSearchParams,
  runs: Item[],
  saved: Item[],
) {
  if (id === 'top100')
    return {
      ...d.top,
      warning: 'Bundled preview list. Live refresh is disabled.',
    };
  if (id === 'refresh') throw Error('Live refresh requires the Python app.');
  const list: Item[] = read('universes');
  if (!key && !b.base) return list.map(status);
  if (!key) {
    const pool = [
      ...(b.pool.presets ? [...samples.map(k=>d.defs[k]),reverseSma(d.defs.sma_crossover)] : []),
      ...(b.pool.saved ? saved.map(s=>s.definition) : []),
    ];
    const usable=pool.filter(supported);
    if(!usable.length)throw Error('Select the demo presets or save a supported long-only rule.');
    const day=latestBar();
    const jobs:Item[]=[];
    const companies=d.top.companies.slice(0,b.max_companies||100).map((c:Item)=>{
      const matched:Item[]=[];
      for(const template of usable){
        const strategy={...template,...b.base,instrument:c.symbol};
        const signal=evaluate(strategy,day,day);
        const bar=signal.bar(day);
        if(!bar.buy||bar.sell)continue;
        const t={...ticket(strategy,b.evaluation.mode==='split'),signalDay:day};
        jobs.push(t);
        matched.push({name:t.name,id:t.id,status:'done',activation:signal.entry});
        if(b.max_active_per_company>0&&matched.length>=b.max_active_per_company)break;
      }
      return {...c,status:matched.length?'done':'no_active',scan:{checked:usable.length,active:matched.length,bar_date:barDate(day)},strategies:matched};
    });
    const n=companies.length;
    const active=companies.filter((c:Item)=>c.strategies.length).length;
    const run = {
      id: uid(),
      status: 'done',
      created_at: now(),
      until: Date.now() + 2500,
      elapsed_s: 3,
      companies,
      config: b,
      universe: d.top,
      current: { active: 0, done: 0 },
      signalDay:day,
      notes: [barDate(day)+' · Simulated daily entry matches. Performance figures replay sample backtests and are independent of these signals.',...(pool.length>usable.length?[(pool.length-usable.length)+' unsupported saved rules skipped.']:[])],
      log: ['Loaded sample results.'],
      counts: {
        companies_total: n,
        companies_done: n,
        companies_ok: active,
        companies_no_active: n-active,
        companies_failed: 0,
        active_found: jobs.length,
        backtests_ok: jobs.length,
        backtests_failed: 0,
        backtests_skipped: 0,
      },
    };
    save('runs', [...jobs, ...runs]);
    save('universes', [run, ...list]);
    return run;
  }
  const t = list.find((r) => r.id === key);
  if (!t) throw Error('Run not found in this browser.');
  if (action === 'cancel' || action === 'resume') {
    t.status = action === 'resume' ? 'done' : 'cancelled';
    save('universes', list);
  }
  if (action !== 'results') return status(t);
  const rows: Item[] = await Promise.all(
    t.companies.flatMap((c:Item)=>c.strategies.filter((a:Item)=>t.signalDay==null||runs.some(r=>r.id===a.id)).map(async (a:Item) => {
      const job = runs.find((r) => r.id === a.id);
      const replay=job?await result(job):null;
      const windows=replay?.runs??[];
      const w=windows.find((x:Item)=>x.label==='validation')??windows.at(-1);
      return {
        ...(w ? { ...metrics(w), ...charges(replay) } : {}),
        company: c.name,
        symbol: c.symbol,
        strategy: a.name,
        section: 'Preview',
        status: w ? 'done' : 'skipped',
        activation: a.activation,
        backtest_id: job?.id,signalDay:t.signalDay,
      };
    })),
  );
  const min = Number(q.get('min_trades') || 5),
    eligible = rows.filter((r) => r.n_trades >= min);
  const rank = (k: string) =>
    eligible
      .filter((r) => r[k] != null)
      .sort((a, b) => b[k] - a[k])
      .slice(0, 10);
  const comparison = Array.from(new Set(eligible.map((r) => r.strategy)))
    .map((strategy) => {
      const group = eligible.filter((r) => r.strategy === strategy);
      const median = (k: string) => {
        const a = group
          .map((r) => r[k])
          .filter((x) => x != null)
          .sort((a, b) => a - b);
        return a.length
          ? (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) /
              2
          : null;
      };
      return {
        strategy,
        section: 'Preview',
        companies: group.length,
        median_cagr_pct: median('cagr_pct'),
        median_sharpe: median('sharpe'),
        median_profit_factor: median('profit_factor'),
        median_max_drawdown_pct: median('max_drawdown_pct'),
        median_win_rate_pct: median('win_rate_pct'),
        pct_companies_profitable:
          (100 * group.filter((r) => r.total_return_pct > 0).length) /
          group.length,
      };
    })
    .sort(
      (a, b) =>
        (b.median_cagr_pct ?? -Infinity) - (a.median_cagr_pct ?? -Infinity),
    );
  return {
    rows,
    summary: {
      counts: t.counts,
      min_trades: min,
      ranked_rows: eligible.length,
      best_strategy: comparison[0],
      strategy_comparison: comparison,
      rank_cagr: rank('cagr_pct'),
      rank_sharpe: rank('sharpe'),
      rank_profit_factor: rank('profit_factor'),
      rank_max_drawdown: rank('max_drawdown_pct'),
      no_active: t.companies.filter((c:Item)=>!c.strategies.length).map((c:Item)=>({...c,company:c.name})),
      failed_companies: [],
    },
  };
}
