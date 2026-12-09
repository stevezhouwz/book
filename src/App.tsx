import { useEffect } from 'react';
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
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;

    const getKb = () => (vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0);

    const sync = () => {
      const kb = getKb();
      document.documentElement.style.setProperty('--kb', `${kb}px`);
      if (kb > 80) {
        document.documentElement.style.setProperty('--kb-fallback', '0px');
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || !el.matches('input, textarea')) return;
      const inSheet = !!el.closest('.sheet');
      clearTimeout(fallbackTimer);
      setTimeout(() => {
        sync();
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
      fallbackTimer = setTimeout(() => {
        sync();
        if (inSheet && isTouch && getKb() <= 80) {
          document.documentElement.style.setProperty('--kb-fallback', '38vh');
        }
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 280);
    };

    const onFocusOut = () => {
      clearTimeout(fallbackTimer);
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active || !active.matches('input, textarea')) {
          document.documentElement.style.setProperty('--kb-fallback', '0px');
          sync();
        }
      }, 120);
    };

    vv?.addEventListener('resize', sync);
    vv?.addEventListener('scroll', sync);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      clearTimeout(fallbackTimer);
      vv?.removeEventListener('resize', sync);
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
        <main className="screen" key={tab}>
          {tab === 'home' && <Home />}
          {tab === 'stats' && <Stats />}
          {tab === 'assets' && <Assets />}
          {tab === 'me' && <Me />}
        </main>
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
