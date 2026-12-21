'use client';
// App-wide state: the strategy being edited, data settings, catalogue, toasts and theme.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Asset, CatalogItem, DataCfg, Preset, Strategy } from './types';

type ThemePref = 'system' | 'light' | 'dark';
interface Toast { id: number; kind: 'info' | 'error'; text: string }
interface Ctx {
  ready: boolean; bootError: string | null;
  strategy: Strategy; setStrategy: (s: Strategy | ((p: Strategy) => Strategy)) => void;
  data: DataCfg; setData: (d: Partial<DataCfg>) => void;
  evaluation: { mode: string }; setEvaluation: (e: { mode: string }) => void;
  asset: Asset | null; setAsset: (a: Asset | null) => void;
  presets: Preset[]; catalog: CatalogItem[]; catalogMap: Record<string, CatalogItem>;
  loadPreset: (id: string, params?: Record<string, any>) => Promise<void>;
  toasts: Toast[]; toast: (text: string, kind?: 'info' | 'error') => void; dismissToast: (id: number) => void;
  themePref: ThemePref; setThemePref: (t: ThemePref) => void;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);

const today = () => new Date().toISOString().slice(0, 10);
export const DEFAULT_DATA: DataCfg = { provider: 'synthetic_demo', start: '2024-01-01', end: '2025-12-31', adjusted: true, refresh: false };

function store<T>(key: string, fallback: T): T {
  try { const s = sessionStorage.getItem(key); return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [strategy, setStrategyState] = useState<Strategy>({});
  const [data, setDataState] = useState<DataCfg>(DEFAULT_DATA);
  const [evaluation, setEvaluation] = useState({ mode: 'single' });
  const [asset, setAsset] = useState<Asset | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [themePref, setThemePrefState] = useState<ThemePref>('system');
  const nextId = useRef(1);

  const toast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    const id = nextId.current++;
    setToasts(t => [...t, { id, kind, text }]);
    if (kind === 'info') setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 6000);   // errors stay until closed
  }, []);
  const dismissToast = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), []);

  const setStrategy = useCallback((s: Strategy | ((p: Strategy) => Strategy)) => setStrategyState(prev => (typeof s === 'function' ? s(prev) : s)), []);
  const setData = useCallback((d: Partial<DataCfg>) => setDataState(p => ({ ...p, ...d })), []);

  const loadPreset = useCallback(async (id: string, params?: Record<string, any>) => {
    const r = await api('/api/strategies/from-preset', { method: 'POST', body: { preset: id, params } });
    setStrategyState(prev => ({ ...r.strategy, instrument: prev.instrument ?? '', benchmark: prev.benchmark ?? null }));
  }, []);

  // boot: catalogue, presets, restore session
  useEffect(() => {
    (async () => {
      try {
        const [p, c] = await Promise.all([api<Preset[]>('/api/strategies/presets'), api<CatalogItem[]>('/api/indicators/catalog')]);
        setPresets(p); setCatalog(c);
        const saved = store<Strategy | null>('bs.strategy', null);
        if (saved && saved.entry_rules) setStrategyState(saved);
        else { const r = await api('/api/strategies/from-preset', { method: 'POST', body: { preset: 'sma_crossover' } }); setStrategyState({ ...r.strategy, instrument: '', benchmark: null }); }
        setDataState(store('bs.data', DEFAULT_DATA)); setEvaluation(store('bs.eval', { mode: 'single' })); setAsset(store('bs.asset', null));
        setThemePrefState((localStorage.getItem('theme') as ThemePref) || 'system');
        setReady(true);
      } catch (e: any) { setBootError(e.message); }
    })();
  }, []);
  useEffect(() => { if (!ready) return; try { sessionStorage.setItem('bs.strategy', JSON.stringify(strategy)); sessionStorage.setItem('bs.data', JSON.stringify(data)); sessionStorage.setItem('bs.eval', JSON.stringify(evaluation)); sessionStorage.setItem('bs.asset', JSON.stringify(asset)); } catch {} }, [ready, strategy, data, evaluation, asset]);

  const setThemePref = useCallback((t: ThemePref) => {
    setThemePrefState(t);
    try { t === 'system' ? localStorage.removeItem('theme') : localStorage.setItem('theme', t); } catch {}
    applyTheme(t);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => { if (!localStorage.getItem('theme')) applyTheme('system'); };
    mq.addEventListener('change', on); return () => mq.removeEventListener('change', on);
  }, []);

  const catalogMap = useMemo(() => Object.fromEntries(catalog.map(c => [c.name, c])), [catalog]);
  const value: Ctx = { ready, bootError, strategy, setStrategy, data, setData, evaluation, setEvaluation, asset, setAsset, presets, catalog, catalogMap, loadPreset, toasts, toast, dismissToast, themePref, setThemePref };
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
