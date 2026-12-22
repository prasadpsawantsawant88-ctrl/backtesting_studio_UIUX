'use client';
// Small design-system parts: buttons, tabs, chips, banners, badges, tooltip, stat blocks, fields, toasts.
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon } from './Icons';
import { useApp } from '@/lib/state';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

type BtnProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'form'> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; why?: string; form?: boolean };
export function Button({ variant = 'secondary', why, form, className, disabled, children, ...rest }: BtnProps) {
  const base = 'studio-button inline-flex items-center justify-center gap-2 rounded-btn text-btn px-3 py-1 ' + (form ? 'min-h-10' : 'min-h-9') + ' min-w-9 max-lg:min-h-11';
  const look = {
    primary: 'bg-primary text-[var(--on-primary)] font-semibold',
    secondary: 'bg-surface border border-line text-body font-semibold hover:bg-canvas',
    ghost: 'text-body hover:bg-canvas',
    danger: 'border border-loss text-loss bg-surface font-semibold hover:bg-canvas',
  }[variant];
  return <button {...rest} disabled={disabled} title={disabled && why ? why : rest.title} data-variant={variant} className={cx(base, look, disabled && 'opacity-40 cursor-not-allowed', className)}>{children}</button>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('studio-card bg-surface border border-line rounded-card', className)}>{children}</div>;
}
/** Two-panel row: stacks below 1024px; vertical divider on desktop, horizontal rule when stacked. */
export function Split({ left, right, cols = 'lg:grid-cols-[minmax(0,1.07fr)_minmax(0,1fr)]' }: { left: ReactNode; right: ReactNode; cols?: string }) {
  return <div className={cx('grid grid-cols-1', cols)}><div className="px-4 lg:px-6 py-6 max-lg:border-b max-lg:border-line lg:border-r lg:border-line min-w-0">{left}</div><div className="px-4 lg:px-6 py-6 min-w-0">{right}</div></div>;
}
export const Section = ({ title, children, right }: { title: string; children?: ReactNode; right?: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 mb-3"><h2 className="text-section font-semibold text-text">{title}</h2>{right}{children}</div>
);
export const Hairline = () => <div className="hairline-x" role="separator" />;

/** Tab row; selection mirrored in the URL hash (design spec). */
export function Tabs({ tabs, active, onChange, right }: { tabs: { id: string; label: string; done?: boolean }[]; active: string; onChange: (id: string) => void; right?: ReactNode }) {
  const strip=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const box=strip.current, tab=box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if(!box||!tab)return;
    const x=tab.getBoundingClientRect(), b=box.getBoundingClientRect();
    if(x.left<b.left||x.right>b.right)box.scrollLeft+=x.left-b.left-(b.width-x.width)/2;
  },[active]);
  return (
    <div ref={strip} onKeyDown={e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      const items=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]'));
      const i=items.indexOf(e.target as HTMLButtonElement);if(i<0)return;
      e.preventDefault();
      const next=items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowRight'?1:-1)+items.length)%items.length];
      next.focus();next.click();
    }} className="flex items-center h-[49px] border-b border-line px-4 lg:px-6 overflow-x-auto" role="tablist">
      <div className="flex gap-7 flex-1 min-w-max">
        {tabs.map(t => (
          <button key={t.id} role="tab" tabIndex={active===t.id?0:-1} aria-selected={active === t.id} onClick={() => onChange(t.id)}
            className={cx('whitespace-nowrap px-[6px] h-[49px] text-base13 border-b-2 transition-colors duration-[120ms] max-lg:min-h-[40px]', active === t.id ? 'text-navy font-semibold border-tab-line' : 'text-body border-transparent hover:text-text')}>
            {t.done && <Icon name="check" size={12} className="inline mr-1 -mt-0.5" />}{t.label}
          </button>
        ))}
      </div>
      {right}
    </div>
  );
}
export function useHashTab(tabs: string[], fallback: string): [string, (t: string) => void] {
  const [tab, setTab] = useState(fallback);
  useEffect(() => {
    const read = () => { const h = window.location.hash.replace('#', ''); setTab(tabs.includes(h)?h:fallback); };
    read(); window.addEventListener('hashchange', read); return () => window.removeEventListener('hashchange', read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [tab, (t: string) => { if(t===tab)return; setTab(t); window.history.pushState(null, '', `#${t}`); }];
}

/** Noninteractive status label used in tables. */
export function StatusBadge({ tone = 'muted', title, children }: { tone?: 'good' | 'bad' | 'warn' | 'muted'; title?: string; children: ReactNode }) {
  const color = { good: 'text-gain', bad: 'text-loss', warn: 'text-warn', muted: 'text-muted' }[tone];
  return <span title={title} className={cx('inline-flex items-center px-2 rounded-full border border-current text-chip font-semibold leading-5', color)}>{children}</span>;
}

export function Chip({ children, active, onClick, className }: { children: ReactNode; active?: boolean; onClick?: () => void; className?: string }) {
  const cls = cx('inline-flex items-center min-h-6 px-3 rounded-full border text-chip transition-colors duration-150', active ? 'bg-nav-active border-primary text-navy' : 'bg-surface border-line text-body', onClick && 'hover:border-tab-line cursor-pointer py-1 max-lg:min-h-10', className);
  return onClick ? <button type="button" aria-pressed={!!active} onClick={onClick} className={cls}>{children}</button> : <span className={cls}>{children}</span>;
}
export function LegendChip({ color, label, off, onClick, dashed }: { color: string; label: string; off?: boolean; onClick?: () => void; dashed?: boolean }) {
  return (
    <button type="button" aria-pressed={!off} onClick={onClick} className={cx('relative inline-flex items-center min-h-8 max-lg:min-h-10 pl-7 pr-3 rounded-full border border-line bg-surface text-chip text-body', off && 'opacity-50 line-through')}>
      <span className="absolute left-2 top-1/2 -translate-y-1/2 w-[11px] h-[11px] rounded-mark" style={{ background: dashed ? `repeating-linear-gradient(90deg, ${color} 0 3px, transparent 3px 5px)` : color }} />{label}
    </button>
  );
}

export function Banner({ kind, title, children, onClose }: { kind: 'warn' | 'info' | 'error'; title?: string; children?: ReactNode; onClose?: () => void }) {
  const look = { warn: 'border-yellow text-warn', info: 'bg-nav-active border-primary text-navy', error: 'border-loss text-body' }[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cx('relative border rounded-card px-4 py-3 text-base13 flex gap-2', look)} style={kind === 'warn' ? { background: 'color-mix(in srgb, var(--yellow) 20%, transparent)' } : undefined}>
      <Icon name={kind === 'error' ? 'cross' : kind === 'warn' ? 'warn' : 'help'} size={16} className={cx('mt-[2px] shrink-0', kind === 'error' && 'text-loss')} />
      <div className="min-w-0">{title && <div className={cx('font-semibold', kind === 'error' && 'text-loss')}>{title}</div>}<div className={cx(kind === 'error' && 'text-body')}>{children}</div></div>
      {onClose && <button onClick={onClose} aria-label="Dismiss" className="ml-auto self-start"><Icon name="cross" size={14} /></button>}
    </div>
  );
}
export function SyntheticRibbon() {
  return <div className="px-4 lg:px-6 py-3 text-base13 font-medium text-warn border border-yellow rounded-card" style={{ background: 'color-mix(in srgb, var(--yellow) 25%, transparent)' }} role="status">Synthetic data. For interface testing only. This preview is stored in this browser only.</div>;
}

const BADGE_TIPS: Record<string, string> = {
  Exploratory: 'One backtest on one period. If you picked the rules after seeing this period, it is in-sample and not independent validation.',
  Training: 'Chronological training segment. Fine for building rules; not independent evidence.',
  Validation: 'Held-out segment used to check the fixed rules once. Retuning after viewing it makes it in-sample.',
  'Final test': 'Untouched final segment. Do not use it to choose parameters, strategies or companies.',
};
export function EvalBadge({ kind, locked }: { kind: string; locked?: boolean }) {
  return <span title={BADGE_TIPS[kind]} className="inline-flex items-center gap-1 text-[12px] rounded-pill border border-line px-2 py-[2px] text-body">{locked && <Icon name="lock" size={11} />}{kind}</span>;
}

/** Help icon with a dark tooltip: opens on hover and focus, closes on Escape. */
export function Help({ text, label = 'More information' }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false); const id = useId();
  const anchor=useRef<HTMLSpanElement>(null);
  const [offset,setOffset]=useState(0);
  useEffect(()=>{
    if(!open)return;
    const place=()=>{
      const box=anchor.current?.getBoundingClientRect();
      if(!box)return;
      const x=box.left+box.width/2;
      const half=Math.min(140,window.innerWidth/2-12);
      setOffset(Math.max(half+12,Math.min(x,window.innerWidth-half-12))-x);
    };
    place();window.addEventListener('resize',place);
    return ()=>window.removeEventListener('resize',place);
  },[open]);
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open]);
  return (
    <span ref={anchor} className="relative inline-flex align-middle ml-1" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label={label} aria-describedby={open ? id : undefined} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        className="relative after:absolute after:-inset-1 w-4 h-4 rounded-full border border-muted text-muted text-[12px] leading-none flex items-center justify-center">?</button>
      {open && <span id={id} role="tooltip" style={{marginLeft:offset}} className="absolute z-50 left-1/2 -translate-x-1/2 top-[22px] bg-tooltip text-white text-tip rounded-btn px-3 py-2 w-max max-w-[min(280px,calc(100vw-24px))] whitespace-normal text-left font-normal">{text}</span>}
    </span>
  );
}
export const Unavailable = ({ reason }: { reason: string }) => <span className="text-muted">n/a<Help text={reason} label="Why is this unavailable" /></span>;

export function StatBlock({ label, value, tone, tip, caption }: { label: ReactNode; value: ReactNode; tone?: string; tip?: string; caption?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className={cx('text-big font-semibold text-text num break-words', tone)}>{value}</div>
      <div className="text-base13 text-body leading-5 mt-1">{label}{tip && <Help text={tip} />}{caption && <div className="text-muted">{caption}</div>}</div>
    </div>
  );
}
export function Field({ label, helper, error, children, className }: { label: string; helper?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="block text-base13 text-body mb-1">{label}</span>{children}
      {error ? <span className="flex gap-1 items-center text-chip text-loss mt-1"><Icon name="cross" size={12} />{error}</span> : helper ? <span className="block text-chip text-muted mt-1">{helper}</span> : null}
    </label>
  );
}
const inputCls = 'studio-field min-w-0 w-full h-10 max-lg:h-11 rounded-btn border border-line bg-surface px-3 text-base13 text-body focus:border-primary disabled:opacity-50';
export function Input({ suffix, className, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { suffix?: string }) {
  return <span className="relative block"><input {...p} className={cx(inputCls, p.type === 'number' && 'num', suffix && 'pr-9', className)} />{suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted text-chip pointer-events-none">{suffix}</span>}</span>;
}
export function Select({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) { return <select {...p} className={cx(inputCls, className)}>{children}</select>; }

export function Empty({ icon, text, action }: { icon: Parameters<typeof Icon>[0]['name']; text: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 p-6 text-center bg-surface rounded-card text-center"><Icon name={icon} size={28} className="text-icon" /><p className="text-body">{text}</p>{action}</div>;
}
export const Loading = ({ label = 'Loading…', className = 'p-6' }: { label?: string; className?: string }) =>
  <div role="status" className={cx('grid gap-2 text-muted', className)}><span>{label}</span><Skeleton h={8} w={160} /></div>;
export const Skeleton = ({ h = 20, w = '100%' }: { h?: number; w?: number | string }) => <div className="skeleton" style={{ height: h, width: w }} />;

export function ProgressBar({ value }: { value: number }) {
  return <div className="h-1 bg-line rounded-[2px]" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><div className="h-1 bg-primary rounded-[2px] transition-all duration-[180ms]" style={{ width: `${value}%` }} /></div>;
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[min(360px,calc(100vw-32px))]" aria-live="polite">
      {toasts.map(t => <div key={t.id} className="shadow-float"><Banner kind={t.kind === 'error' ? 'error' : 'info'} onClose={() => dismissToast(t.id)}>{t.text}</Banner></div>)}
    </div>
  );
}
/** Simple dropdown menu used for the split button and the export menu. */
export function Menu({ trigger, children, align = 'right' }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>{trigger({ open, toggle: () => setOpen(o => !o) })}
      {open && <div role="menu" className={cx('absolute z-40 top-full mt-2 min-w-[200px] bg-surface border border-line rounded-btn shadow-float py-1', align === 'right' ? 'right-0' : 'left-0')}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
export const MenuItem = ({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => (
  <button role="menuitem" disabled={disabled} onClick={onClick} className="block w-full text-left px-3 py-2 text-base13 text-body hover:bg-canvas disabled:opacity-40 max-lg:min-h-[40px]">{children}</button>
);
