import { useMemo, useState } from 'react';
import { useApp } from '../lib/store';
import { Group, Row } from '../components/ui';
import { Logo } from '../components/Logo';
import { LedgerSheet } from '../components/LedgerSheet';

export function Me() {
  const data = useApp((s) => s.data);
  const settings = useApp((s) => s.settings);
  const push = useApp((s) => s.push);
  const toast = useApp((s) => s.toast);
  const [ledgerOpen, setLedgerOpen] = useState(false);

  const curLedger = data.ledgers.find((l) => l.id === (settings.currentLedgerId || 'default')) ?? data.ledgers[0];

  const days = useMemo(() => new Set(data.transactions.map((t) => t.date.slice(0, 10))).size, [data.transactions]);
  const themeText = settings.theme === 'system' ? '跟随系统' : settings.theme === 'dark' ? '深色' : '浅色';

  return (
    <div className="screen-inner">
      <header className="screen-head">
        <h1>我的</h1>
      </header>

      <section className="profile card">
        <Logo size={58} />
        <div className="profile-main">
          <div className="profile-name">流光记账</div>
          <div className="profile-sub">让每一笔花销都清晰可见</div>
        </div>
      </section>
      <section className="profile-stats card">
        <div>
          <b className="num">{days}</b>
          <span>记账天数</span>
        </div>
        <div>
          <b className="num">{data.transactions.length}</b>
          <span>总笔数</span>
        </div>
        <div>
          <b className="num">{data.accounts.filter((a) => !a.archived).length}</b>
          <span>账户</span>
        </div>
      </section>

      <Group title="记账管理">
        <Row icon="wallet" color="#2563EB" title="多账本管理" value={curLedger?.name ?? '默认账本'} onClick={() => setLedgerOpen(true)} />
        <Row icon="target" color="#C98A3D" title="预算管理" value={data.budgets.length ? `${data.budgets.length} 项` : '未设置'} onClick={() => push('budget')} />
        <Row icon="repeat" color="#2E7D62" title="周期记账" value={data.recurring.length ? `${data.recurring.filter((r) => r.enabled).length} 条生效` : ''} onClick={() => push('recurring')} />
        <Row icon="tags" color="#B85D74" title="分类管理" onClick={() => push('categories')} />
      </Group>

      <Group title="偏好设置">
        <Row
          icon="palette"
          color="#525866"
          title="外观与玻璃"
          sub={`透明度 ${Math.round((settings.glassOpacity ?? 0.62) * 100)}%`}
          value={`${themeText} · ${settings.currency}`}
          onClick={() => push('appearance')}
        />
        <Row icon="lock" color="#4676A6" title="安全锁" value={settings.lockEnabled ? '已开启' : '未开启'} onClick={() => push('security')} />
      </Group>

      <Group title="数据">
        <Row icon="database" color="#2F8A8C" title="备份与恢复" sub="导出 / 导入 JSON、CSV" onClick={() => push('data')} />
      </Group>

      <Group>
        <Row icon="info" color="#787570" title="关于" value="v1.0.0" onClick={() => toast('流光记账 v1.0.0 · 数据仅保存在本机', 'info')} />
      </Group>
      <p className="foot-note">所有数据均加密存储于本地设备，不会上传任何服务器</p>
      <LedgerSheet open={ledgerOpen} onClose={() => setLedgerOpen(false)} />
    </div>
  );
}
