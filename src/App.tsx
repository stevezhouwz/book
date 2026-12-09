import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useApp, type Route } from './lib/store';
import { TabBar } from './components/TabBar';
import { ConfirmHost, ToastHost } from './components/Overlays';
import { Logo } from './components/Logo';
import { Home } from './screens/Home';
import { Stats } from './screens/Stats';
import { Assets, AccountDetail } from './screens/Assets';
import { Me } from './screens/Me';
import { EntrySheet } from './screens/EntrySheet';
import { BudgetPage } from './screens/BudgetPage';
import { RecurringPage } from './screens/RecurringPage';
import { CategoryPage } from './screens/CategoryPage';
import { AppearancePage, SecurityPage } from './screens/SettingsPages';
import { DataPage } from './screens/DataPage';
import { LockScreen } from './screens/LockScreen';

function RouteView({ route }: { route: Route }) {
  switch (route.name) {
    case 'budget':
      return <BudgetPage />;
    case 'recurring':
      return <RecurringPage />;
    case 'categories':
      return <CategoryPage />;
    case 'security':
      return <SecurityPage />;
    case 'appearance':
      return <AppearancePage />;
    case 'data':
      return <DataPage />;
    case 'account':
      return <AccountDetail id={route.params?.id ?? ''} />;
  }
}

function useTheme() {
  const theme = useApp((s) => s.settings.theme);
  const glassOpacity = useApp((s) => s.settings.glassOpacity);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0A0E15' : '#EDF1F7');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const a = Math.max(0.3, Math.min(0.92, glassOpacity ?? 0.62));
    document.documentElement.style.setProperty('--glass-alpha', String(a));
  }, [glassOpacity]);
}

function useAutoLock() {
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      const { settings, setLocked } = useApp.getState();
      if (document.hidden) hiddenAt = Date.now();
      else if (settings.lockEnabled && settings.patternHash && hiddenAt && Date.now() - hiddenAt >= settings.lockDelay * 1000) {
        setLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
}

function useKeyboardAvoid() {
  useEffect(() => {
    const vv = window.visualViewport;
    const sync = () => {
      if (!vv) return;
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const root = document.documentElement.style;
      root.setProperty('--kb', `${kb}px`);
      root.setProperty('--vv-h', `${Math.round(vv.height)}px`);
      root.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
    };
    const resetScroll = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      document.documentElement.scrollLeft = 0;
      document.documentElement.scrollTop = 0;
    };
    const scrollEl = (el: HTMLElement) => {
      sync();
      el.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || !el.matches('input, textarea')) return;
      setTimeout(() => scrollEl(el), 60);
      setTimeout(() => scrollEl(el), 220);
      setTimeout(() => scrollEl(el), 400);
    };
    const onFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active || !active.matches('input, textarea')) {
          resetScroll();
        }
        sync();
      }, 140);
    };
    const onVvResize = () => {
      sync();
      const active = document.activeElement as HTMLElement | null;
      if (active && active.matches('input, textarea')) {
        active.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
      }
    };
    sync();
    vv?.addEventListener('resize', onVvResize);
    vv?.addEventListener('scroll', sync);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      vv?.removeEventListener('resize', onVvResize);
      vv?.removeEventListener('scroll', sync);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);
}

export default function App() {
  const ready = useApp((s) => s.ready);
  const error = useApp((s) => s.error);
  const tab = useApp((s) => s.tab);
  const stack = useApp((s) => s.stack);
  const locked = useApp((s) => s.locked);
  const screenRef = useRef<HTMLElement>(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    setShowTop(false);
  }, [tab]);

  useEffect(() => {
    useApp.getState().init();
  }, []);
  useTheme();
  useAutoLock();
  useKeyboardAvoid();

  if (error)
    return (
      <div className="splash">
        <Logo size={64} />
        <p className="neg">启动失败：{error}</p>
      </div>
    );
  if (!ready)
    return (
      <div className="splash">
        <Logo size={72} />
      </div>
    );

  return (
    <>
      <div className="bg-blobs" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="app">
        <main
          ref={screenRef}
          className="screen"
          key={tab}
          onScroll={(e) => setShowTop(e.currentTarget.scrollTop > 360)}
        >
          {tab === 'home' && <Home />}
          {tab === 'stats' && <Stats />}
          {tab === 'assets' && <Assets />}
          {tab === 'me' && <Me />}
        </main>
        {showTop && (
          <button
            className="to-top glass"
            onClick={() => screenRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="回到顶部"
          >
            <ArrowUp size={15} /> 顶部
          </button>
        )}
        <TabBar />
      </div>
      {stack.map((r) => (
        <RouteView key={r.key} route={r} />
      ))}
      <EntrySheet />
      <ConfirmHost />
      <ToastHost />
      {locked && <LockScreen />}
    </>
  );
}
