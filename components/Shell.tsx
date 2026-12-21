'use client';
import {onDownload} from '@/lib/exports';
// App shell from the design spec: 199px sidebar, page title + split button, one white card for content.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Icon, Logo, type IconName } from './Icons';
import { Banner, Button, Menu, MenuItem, Toasts, cx } from './ui';
import { useApp } from '@/lib/state';

const GROUPS: { items: [string, string, IconName][]; gapBefore: number }[] = [
  { gapBefore: 0, items: [['/', 'Dashboard', 'dashboard'], ['/new/', 'New Backtest', 'new']] },
  { gapBefore: 28, items: [['/builder/', 'Strategy Builder', 'builder'], ['/library/', 'Strategy Library', 'library'], ['/results/', 'Backtest Results', 'results']] },
  { gapBefore: 28, items: [['/compare/', 'Strategy Comparison', 'compare'], ['/universe/', 'Top 100 Scan', 'dashboard'], ['/saved/', 'Saved Research', 'saved']] },
];
const BOTTOM: [string, string, IconName][] = [['/settings/', 'Data Sources and Settings', 'settings'], ['/help/', 'Help', 'help'], ['/account/', 'Account', 'account']];
const TITLES: Record<string, string> = { '/': 'Dashboard', '/new': 'New backtest', '/builder': 'Strategy builder', '/library': 'Strategy library', '/results': 'Backtest results', '/compare': 'Strategy comparison', '/saved': 'Saved research', '/universe': 'Top 100 scan', '/settings': 'Data sources and settings', '/help': 'Help', '/account': 'Account' };

function NavItem({ href, label, icon, active, rail, onClick }: { href: string; label: string; icon: IconName; active: boolean; rail: boolean; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} aria-current={active ? 'page' : undefined} aria-label={rail ? label : undefined} title={rail ? label : undefined}
      className={cx('flex items-center h-[39px] rounded-pill text-nav transition-colors duration-[120ms] mb-[3px] max-lg:min-h-[40px]',
        rail ? 'w-[40px] ml-2 justify-center' : 'w-[159px] ml-4 pl-[14px]', active ? 'bg-nav-active text-navy' : 'text-body hover:bg-canvas')}>
      <Icon name={icon} stroke={active ? 'var(--navy)' : 'var(--icon)'} className={rail ? '' : 'mr-[9px]'} />{!rail && <span className="truncate">{label}</span>}
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = (usePathname() || '/').replace(/\/$/, '') || '/';
  const router = useRouter();
  const { ready, bootError } = useApp();
  const [rail, setRail] = useState(false);
  const [drawer, setDrawer] = useState(false);
  useEffect(()=>{document.addEventListener("click",onDownload);return ()=>document.removeEventListener("click",onDownload)},[]);
  useEffect(() => { try { setRail(localStorage.getItem('rail') === '1'); } catch {} }, []);
  const toggleRail = () => setRail(r => { try { localStorage.setItem('rail', r ? '0' : '1'); } catch {} return !r; });
  const active = (href: string) => (href === '/' ? path === '/' : path === href.replace(/\/$/, ''));
  const showRail = rail;

  return (
    <div className="relative bg-canvas lg:flex min-h-screen lg:min-h-[calc(100vh-46px)]">
      {drawer && <div className="fixed inset-0 bg-black/30 z-40 lg:hidden" onClick={() => setDrawer(false)} aria-hidden />}
      <aside aria-label="Primary" className={cx('bg-surface flex flex-col shrink-0 z-50 transition-[width,transform] duration-[180ms]',
        'max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-[199px]', drawer ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full', showRail ? 'lg:w-[56px]' : 'lg:w-[199px]')}>
        <div className="relative h-[98px] shrink-0">
          <button aria-label="Collapse or expand sidebar" onClick={() => (window.innerWidth < 1024 ? setDrawer(false) : toggleRail())} className="absolute left-[31px] top-[26px] w-4 h-[11px] max-lg:min-h-[40px]" style={{ left: showRail ? 20 : 31 }}>
            {[0, 5, 10].map(y => <span key={y} className="absolute left-0 w-4 h-[1.4px] bg-[#9a9a9a]" style={{ top: y }} />)}
          </button>
          {!showRail && <div className="absolute left-[71px] top-[17px]"><Logo /></div>}
        </div>
        <nav className="flex flex-col flex-1 pb-4">
          {GROUPS.map((g, gi) => (
            <div key={gi} style={{ marginTop: g.gapBefore }}>
              {g.items.map(([href, label, icon], i) => (
                <div key={href} style={gi === 0 && i === 1 ? { marginTop: 16 } : undefined}>
                  <NavItem href={href} label={label} icon={icon} active={active(href)} rail={showRail} onClick={() => setDrawer(false)} />
                </div>
              ))}
            </div>
          ))}
          <div className="mt-auto pt-6">
            {!showRail && <p className="mx-4 mb-2 text-[11px] leading-[14px] text-muted">Historical research only. No live trading.</p>}
            {BOTTOM.map(([href, label, icon]) => <NavItem key={href} href={href} label={label} icon={icon} active={active(href)} rail={showRail} onClick={() => setDrawer(false)} />)}
          </div>
        </nav>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="flex items-start gap-3 px-4 lg:pl-[18px] lg:pr-[17px] pt-4 lg:pt-[21px] min-h-[85px] pb-4 lg:pb-0">
          <button aria-label="Open navigation" onClick={() => setDrawer(true)} className="lg:hidden w-10 h-10 -ml-2 flex items-center justify-center"><Icon name="dashboard" /></button>
          <h1 className="text-page font-normal text-text m-0 truncate">{TITLES[path] ?? 'Backtesting Studio'}</h1>
          <div className="flex-1" />
          <div id="header-slot" className="flex items-center gap-2 mt-[3px] lg:mt-[3px]" />
          <Menu trigger={({ toggle, open }) => (
            <Button variant="primary" className="min-w-[81px] mt-[3px]" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
              <span className="max-sm:hidden">New backtest</span><span className="sm:hidden">New</span>
              <span aria-hidden className="max-sm:hidden ml-2 inline-block" style={{ width: 0, height: 0, borderLeft: '4px solid transparent', borderRight: '4px solid transparent', borderTop: '5px solid #fff' }} />
            </Button>)}>
            {close => <>
              <MenuItem onClick={() => { close(); router.push('/new/'); }}>New backtest</MenuItem>
              <MenuItem onClick={() => { close(); router.push('/builder/'); }}>New strategy</MenuItem>
              <MenuItem onClick={() => { close(); router.push('/compare/'); }}>New comparison</MenuItem>
            </>}
          </Menu>
        </header>
        <div className="px-5 pb-2 text-chip text-muted">UI preview · Synthetic examples only. Changes are stored in this browser. Runs replay sample results.</div>
        <main className="flex-1 mx-0 lg:ml-[18px] lg:mr-[17px] bg-surface border border-line min-w-0">
          {bootError ? <div className="p-6"><Banner kind="error" title="Preview data unavailable">{bootError}. Reload the page and check that browser storage is enabled.</Banner></div>
            : !ready ? <div className="p-6 text-muted">Loading…</div> : children}
        </main>
        <div className="h-5" />
      </div>
      <Toasts />
    </div>
  );
}
/** Portal target for page-level header actions such as "Download report". */
export const HEADER_SLOT = 'header-slot';
