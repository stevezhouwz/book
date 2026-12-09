import type { CSSProperties } from 'react';
import { ChartPie, CircleUser, Plus, ScrollText, Wallet } from 'lucide-react';
import { useApp, type Tab } from '../lib/store';
import { cls, haptic } from '../lib/utils';

const TABS: { k: Tab; label: string; I: typeof Wallet }[] = [
  { k: 'home', label: '明细', I: ScrollText },
  { k: 'stats', label: '统计', I: ChartPie },
  { k: 'assets', label: '资产', I: Wallet },
  { k: 'me', label: '我的', I: CircleUser },
];

/** iOS 26 标志性分离式 Liquid Glass 底栏：4 项悬浮玻璃胶囊 + 右侧独立圆形「+」键 */
export function TabBar() {
  const tab = useApp((s) => s.tab);
  const setTab = useApp((s) => s.setTab);
  const openEntry = useApp((s) => s.openEntry);
  const activeIdx = Math.max(0, TABS.findIndex((t) => t.k === tab));

  return (
    <div className="dock">
      <nav className="tabbar" role="tablist" aria-label="主导航" style={{ '--i': activeIdx } as CSSProperties}>
        <span className="tab-pill" aria-hidden="true" />
        {TABS.map((t) => (
          <button
            key={t.k}
            role="tab"
            aria-selected={tab === t.k}
            className={cls('tab', tab === t.k && 'active')}
            onClick={() => {
              haptic();
              setTab(t.k);
            }}
          >
            <t.I size={21} strokeWidth={tab === t.k ? 2.4 : 1.9} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      <button
        className="fab-detached"
        onClick={() => {
          haptic(12);
          openEntry();
        }}
        aria-label="记一笔"
      >
        <Plus size={26} strokeWidth={2.5} />
      </button>
    </div>
  );
}
