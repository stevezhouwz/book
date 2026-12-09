import type { CSSProperties } from 'react';
import { ChartPie, CircleUser, Plus, ScrollText, Wallet } from 'lucide-react';
import { useApp, type Tab } from '../lib/store';
import { cls, haptic } from '../lib/utils';

const TABS: ({ k: Tab; label: string; I: typeof Wallet } | null)[] = [
  { k: 'home', label: '明细', I: ScrollText },
  { k: 'stats', label: '统计', I: ChartPie },
  null,
  { k: 'assets', label: '资产', I: Wallet },
  { k: 'me', label: '我的', I: CircleUser },
];

/** 5 列居中「+」液态玻璃悬浮底栏（左右手顺手、曲面屏不遮挡） */
export function TabBar() {
  const tab = useApp((s) => s.tab);
  const setTab = useApp((s) => s.setTab);
  const openEntry = useApp((s) => s.openEntry);
  const activeIdx = Math.max(0, TABS.findIndex((t) => t?.k === tab));

  return (
    <div className="dock">
      <nav className="tabbar" role="tablist" aria-label="主导航" style={{ '--i': activeIdx } as CSSProperties}>
        <span className="tab-pill" aria-hidden="true" />
        {TABS.map((t, i) =>
          t ? (
            <button
              key={t.k}
              role="tab"
              aria-selected={tab === t.k}
              className={cls('tab', tab === t.k && 'active')}
              onClick={() => {
                haptic();
                if (tab === t.k) {
                  document.querySelector('.screen')?.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  setTab(t.k);
                }
              }}
            >
              <t.I size={21} strokeWidth={tab === t.k ? 2.4 : 1.9} />
              <span>{t.label}</span>
            </button>
          ) : (
            <div key={i} className="tab tab-fab-slot">
              <button
                className="fab"
                onClick={() => {
                  haptic(12);
                  openEntry();
                }}
                aria-label="记一笔"
              >
                <Plus size={25} strokeWidth={2.5} />
              </button>
            </div>
          ),
        )}
      </nav>
    </div>
  );
}
