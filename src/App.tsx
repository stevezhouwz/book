import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useApp, type Route } from './lib/store';
import { TabBar } from './components/TabBar';
import { ConfirmHost, ToastHost } from './components/Overlays';
import { UpdateDialog } from './components/UpdateDialog';
import { PrivacyDialog, isPrivacyAccepted } from './components/PrivacyDialog';
import { checkForUpdate, type ReleaseInfo } from './lib/updater';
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

function isTextInput(el: Element | null): el is HTMLElement {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  const t = ((el as HTMLInputElement).type || 'text').toLowerCase();
  return !['checkbox', 'radio', 'file', 'range', 'button', 'submit', 'reset', 'hidden', 'color'].includes(t);
}

function useKeyboardAvoid() {
  useEffect(() => {
    const vv = window.visualViewport;
    const isTouch = navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
    let baseH = Math.max(window.innerHeight, vv?.height ?? 0);
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let scrollRaf = 0;

    const getVvH = () => Math.round(vv?.height ?? window.innerHeight);
    const getVvTop = () => Math.round(vv?.offsetTop ?? 0);

    const sync = () => {
      const h = getVvH();
      const top = getVvTop();
      const active = document.activeElement;
      if (!isTextInput(active) && h > baseH - 40) {
        baseH = Math.max(baseH, h, window.innerHeight);
      }
      const kbFromInner = Math.max(0, Math.round(window.innerHeight - h - top));
      const kbFromBase = Math.max(0, Math.round(baseH - h));
      const kb = Math.max(kbFromInner, kbFromBase);
      const root = document.documentElement.style;
      root.setProperty('--kb', `${kb}px`);
      root.setProperty('--vv-h', `${h}px`);
      root.setProperty('--vv-top', `${top}px`);
      if (kb >= 80) {
        root.setProperty('--kb-fallback', '0px');
      }
      return kb;
    };

    const resetScroll = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      document.documentElement.scrollLeft = 0;
      document.documentElement.scrollTop = 0;
    };

    const scrollEl = (el: HTMLElement, smooth = true) => {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = requestAnimationFrame(() => {
        const container = el.closest('.sheet-body, .page-body, .screen') as HTMLElement | null;
        if (container) {
          const er = el.getBoundingClientRect();
          const cr = container.getBoundingClientRect();
          // 已在舒适可视区间内则不再重复滚动，避免中途停顿或抖动
          if (er.top >= cr.top + 20 && er.bottom <= cr.bottom - 24) return;
          const target = Math.max(0, container.scrollTop + (er.top - cr.top) - (cr.height - er.height) * 0.42);
          container.scrollTo({ top: target, behavior: smooth ? 'smooth' : 'auto' });
        } else {
          el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center', inline: 'nearest' });
        }
      });
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!isTextInput(el)) return;
      document.documentElement.classList.add('kbd-open');
      clearTimeout(fallbackTimer);
      clearTimeout(settleTimer);
      const kbNow = sync();
      if (kbNow >= 80) {
        scrollEl(el, true);
        return;
      }
      // 等待极短时间让原生视口先响应；若未缩放则一次到位抬升，不做多段停顿
      fallbackTimer = setTimeout(() => {
        if (!isTextInput(document.activeElement)) return;
        const kb = sync();
        if (isTouch && kb < 80) {
          document.documentElement.style.setProperty('--kb-fallback', 'min(330px, 44dvh)');
        }
        scrollEl(el, true);
      }, 120);
    };

    const onFocusOut = () => {
      clearTimeout(fallbackTimer);
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const active = document.activeElement;
        if (!isTextInput(active)) {
          document.documentElement.classList.remove('kbd-open');
          document.documentElement.style.setProperty('--kb-fallback', '0px');
          resetScroll();
        }
        sync();
      }, 120);
    };

    const onVvResize = () => {
      const kb = sync();
      const active = document.activeElement as HTMLElement | null;
      if (isTextInput(active)) {
        if (kb >= 80) clearTimeout(fallbackTimer);
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => {
          if (isTextInput(document.activeElement)) scrollEl(document.activeElement, true);
        }, 40);
      }
    };

    const onOrient = () => {
      setTimeout(() => {
        baseH = Math.max(window.innerHeight, vv?.height ?? 0);
        sync();
      }, 250);
    };

    sync();
    vv?.addEventListener('resize', onVvResize);
    vv?.addEventListener('scroll', sync);
    window.addEventListener('resize', onVvResize);
    window.addEventListener('orientationchange', onOrient);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      clearTimeout(fallbackTimer);
      clearTimeout(settleTimer);
      cancelAnimationFrame(scrollRaf);
      vv?.removeEventListener('resize', onVvResize);
      vv?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', onVvResize);
      window.removeEventListener('orientationchange', onOrient);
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
  const [updateInfo, setUpdateInfo] = useState<ReleaseInfo | null>(null);
  const [privacyOk, setPrivacyOk] = useState(() => isPrivacyAccepted());

  useEffect(() => {
    setShowTop(false);
  }, [tab]);

  useEffect(() => {
    useApp.getState().init();
    const flush = () => {
      useApp.getState().flushSync().catch(() => {});
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    if (!ready || !privacyOk) return;
    const t = setTimeout(() => {
      checkForUpdate(false)
        .then((res) => {
          if (res.hasUpdate && res.latest) setUpdateInfo(res.latest);
        })
        .catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
  }, [ready, privacyOk]);
  useTheme();
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('.hero, .card, .glass') as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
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
      <UpdateDialog info={updateInfo} onClose={() => setUpdateInfo(null)} />
      {!privacyOk && <PrivacyDialog onAccept={() => setPrivacyOk(true)} />}
      <ConfirmHost />
      <ToastHost />
      {locked && <LockScreen />}
    </>
  );
}
