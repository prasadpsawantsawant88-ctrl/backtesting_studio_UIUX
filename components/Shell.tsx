'use client';
import {onDownload} from '@/lib/exports';
// Group destinations by task. Keep mobile and desktop navigation in sync.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {PalettePreview} from './PalettePreview';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Icon, Logo, type IconName } from './Icons';
import { Banner, Button, Toasts, cx } from './ui';
import { useApp } from '@/lib/state';

const GROUPS: { title:string; items:[string,string,IconName][] }[] = [
 {title:'',items:[['/', 'Dashboard','dashboard'],['/portfolio/','Portfolio','results']]},
 {title:'Backtesting',items:[['/new/','Single strategy','new'],['/new/?mode=multiple','Multiple strategies','compare'],['/universe/','Top 100 scan','dashboard']]},
 {title:'Strategies',items:[['/library/','Strategy library','library'],['/builder/','Builder','builder']]},
 {title:'Research',items:[['/saved/','Run history','saved'],['/results/','Latest results','results'],['/compare/','Comparisons','compare']]},
];
const BOTTOM: [string, string, IconName][] = [['/settings/', 'Settings', 'settings'], ['/help/', 'Help', 'help'], ['/account/', 'Account', 'account']];
const TITLES: Record<string, string> = { '/': 'Dashboard','/portfolio':'Portfolio', '/new': 'New backtest', '/builder': 'Strategy builder', '/library': 'Strategy library', '/results': 'Backtest results', '/compare': 'Compare runs', '/batch':'Batch results', '/saved': 'Run history', '/universe': 'Top 100 scan', '/settings': 'Data sources and settings', '/help': 'Help', '/account': 'Account' };

function NavItem({ href, label, icon, active, rail, onClick }: { href: string; label: string; icon: IconName; active: boolean; rail: boolean; onClick: () => void }) {
  return (
    <Link href={href} onClick={e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      if(location.pathname==='/new/'&&href.startsWith('/new/')&&new URLSearchParams(location.search).has('draft'))e.preventDefault();
      onClick();
    }} aria-current={active ? 'page' : undefined} aria-label={rail ? label : undefined} title={rail ? label : undefined}
      className={cx('flex items-center h-[39px] rounded-pill text-nav transition-colors duration-[120ms] mb-[3px] max-lg:min-h-[40px]',
        rail ? 'w-[40px] ml-2 justify-center' : 'w-[180px] ml-2 pl-[12px]', active ? 'bg-nav-active text-navy' : 'text-body hover:bg-canvas')}>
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
  const [multiple,setMultiple]=useState(false);
  useEffect(()=>{
    const sync=()=>setMultiple(new URLSearchParams(location.search).get('mode')==='multiple');
    sync();window.addEventListener('setup-mode',sync);window.addEventListener('popstate',sync);
    return ()=>{window.removeEventListener('setup-mode',sync);window.removeEventListener('popstate',sync)};
  },[path]);
  const active = (href: string) => path==='/new'?href===(multiple?'/new/?mode=multiple':'/new/') : (href === '/' ? path === '/' : path === href.replace(/\/$/, ''));
  const [mobile,setMobile]=useState(false);
  useEffect(()=>{
    const query=matchMedia('(max-width: 1023px)');
    const resize=()=>{setMobile(query.matches);setDrawer(false)};
    resize();query.addEventListener('change',resize);
    return ()=>query.removeEventListener('change',resize);
  },[]);
  useEffect(()=>{
    if(!drawer)return;
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setDrawer(false)};
    document.addEventListener('keydown',close);
    document.querySelector<HTMLButtonElement>('aside button')?.focus();
    return ()=>{document.removeEventListener('keydown',close);document.querySelector<HTMLButtonElement>('[aria-label="Open navigation"]')?.focus()};
  },[drawer]);
  useEffect(()=>{
    if(path==='/design.html')window.location.replace('/directions/'+window.location.hash);
  },[path]);
  if(path==='/directions')return <>{children}</>;
  const showRail = rail && !mobile;

  return (
    <div className="relative bg-canvas lg:flex min-h-screen">
      {drawer && <div className="fixed inset-0 bg-black/30 z-40 lg:hidden" onClick={() => setDrawer(false)} aria-hidden />}
      <aside inert={mobile&&!drawer} aria-label="Primary" className={cx('daily-nav overflow-y-auto lg:sticky lg:top-0 lg:h-screen flex flex-col shrink-0 z-50 transition-[width,transform] duration-[180ms]',
        'max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-[216px]', drawer ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full', showRail ? 'lg:w-[56px]' : 'lg:w-[216px]')}>
        <div className="relative h-[74px] shrink-0">
          <button aria-label={mobile?"Close navigation":"Collapse or expand sidebar"} onClick={() => (window.innerWidth < 1024 ? setDrawer(false) : toggleRail())} className="absolute left-[31px] top-[26px] w-4 h-[11px] max-lg:min-h-[40px]" style={{ left: showRail ? 20 : 31 }}>
            {[0, 5, 10].map(y => <span key={y} className="absolute left-0 w-4 h-[1.4px] bg-[#9a9a9a]" style={{ top: y }} />)}
          </button>
          {!showRail && <div className="absolute left-[63px] top-[17px] flex gap-2 items-center font-semibold leading-tight"><Logo /><span>Backtesting<br/>Studio</span></div>}
        </div>
        <nav className="flex flex-col flex-1 pb-4">
          {GROUPS.map((g, gi) => (
            <div key={gi} className={gi?'mt-3':''}>
              {g.title&&!showRail&&<div className="ml-7 mb-1 text-chip font-semibold text-muted">{g.title}</div>}
              {g.items.map(([href, label, icon], i) => (
                <div key={href} >
                  <NavItem href={href} label={label} icon={icon} active={active(href)} rail={showRail} onClick={() => {setDrawer(false);if(path==='/new'&&href.startsWith('/new/'))window.dispatchEvent(new CustomEvent('switch-setup',{detail:href.includes('multiple')}))}} />
                </div>
              ))}
            </div>
          ))}
          <div className="mt-auto pt-6">
            {!showRail && <p className="mx-4 mb-2 text-[12px] leading-[17px] text-muted">End-of-day preview · No live orders.</p>}
            {BOTTOM.map(([href, label, icon]) => <NavItem key={href} href={href} label={label} icon={icon} active={active(href)} rail={showRail} onClick={() => setDrawer(false)} />)}
          </div>
        </nav>
      </aside>

      <div inert={drawer} className="flex-1 min-w-0 flex flex-col">
        <header className="flex flex-wrap items-start gap-3 px-4 lg:px-5 pt-4 lg:pt-5 min-h-[80px] pb-4 lg:pb-0">
          <button aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)} className="lg:hidden w-10 h-10 -ml-2 flex items-center justify-center"><Icon name="dashboard" /></button>
          <h1 className="text-page font-bold text-text m-0 truncate">{TITLES[path] ?? 'Backtesting Studio'}</h1>
          <div className="flex-1" />
          <div id="header-slot" className="empty:hidden max-sm:order-last max-sm:w-full flex items-center gap-2 mt-[3px] lg:mt-[3px]" />
          {path!=='/new' && <Button variant="primary" onClick={()=>router.push('/new/')}><span className="max-sm:hidden">New backtest</span><span className="sm:hidden">New</span></Button>}
        </header>
        {path==='/'&&<Suspense fallback={null}><PalettePreview/></Suspense>}
        <div className="px-5 pb-2 text-chip text-muted">UI preview · Synthetic examples only. Changes are stored in this browser. Runs replay sample results.</div>
        <main className="flex-1 mx-0 lg:mx-5 lg:rounded-card bg-surface border border-line min-w-0">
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
