import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { Group, Row } from '../components/ui';
import { Avatar } from '../components/Avatar';
import { LedgerSheet } from '../components/LedgerSheet';
import { CloudSheet } from '../components/CloudSheet';
import { UpdateDialog } from '../components/UpdateDialog';
import { LegalReaderSheet } from '../components/PrivacyDialog';
import { APP_VERSION, checkForUpdate, type ReleaseInfo } from '../lib/updater';

export function Me() {
  const data = useApp((s) => s.data);
  const settings = useApp((s) => s.settings);
  const cloudSession = useApp((s) => s.cloudSession);
  const syncing = useApp((s) => s.syncing);
  const lastSyncAt = useApp((s) => s.lastSyncAt);
  const push = useApp((s) => s.push);
  const toast = useApp((s) => s.toast);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [checkingUpd, setCheckingUpd] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<ReleaseInfo | null>(null);
  const [legalKind, setLegalKind] = useState<'privacy' | 'terms' | null>(null);

  const handleCheckUpdate = async () => {
    if (checkingUpd) return;
    setCheckingUpd(true);
    try {
      const res = await checkForUpdate(true);
      if (res.hasUpdate && res.latest) {
        setUpdateInfo(res.latest);
      } else {
        toast(`当前已是最新版本 v${APP_VERSION}`, 'success');
      }
    } catch (e) {
      toast(String((e as Error)?.message ?? e), 'error');
    } finally {
      setCheckingUpd(false);
    }
  };

  const curLedger = data.ledgers.find((l) => l.id === (settings.currentLedgerId || 'default')) ?? data.ledgers[0];

  const days = useMemo(() => new Set(data.transactions.map((t) => t.date.slice(0, 10))).size, [data.transactions]);
  const themeText = settings.theme === 'system' ? '跟随系统' : settings.theme === 'dark' ? '深色' : '浅色';

  return (
    <div className="screen-inner">
      <header className="screen-head">
        <h1>我的</h1>
      </header>

      <button className="profile card tappable" onClick={() => setCloudOpen(true)}>
        <Avatar avatar={settings.avatar} nickname={settings.nickname} size={58} />
        <div className="profile-main">
          <div className="profile-name">{settings.nickname || '流光记账用户'}</div>
          <div className="profile-sub">
            {cloudSession
              ? syncing
                ? `${cloudSession.user.email} · 正在同步…`
                : lastSyncAt
                  ? `${cloudSession.user.email} · ${dayjs(lastSyncAt).format('HH:mm')} 已同步`
                  : `${cloudSession.user.email} · 已开启云同步`
              : '登录开启多端云同步'}
          </div>
        </div>
        {!cloudSession ? <span className="btn btn-primary btn-sm">登录</span> : <ChevronRight size={18} className="row-chev" />}
      </button>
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
        <Row
          icon="sparkles"
          color="#2563EB"
          title="检查更新"
          value={checkingUpd ? '检查中…' : `v${APP_VERSION}`}
          onClick={handleCheckUpdate}
        />
        <Row icon="lock" color="#059669" title="隐私政策" onClick={() => setLegalKind('privacy')} />
        <Row icon="receipt" color="#525866" title="用户协议" onClick={() => setLegalKind('terms')} />
        <Row
          icon="info"
          color="#787570"
          title="关于"
          value={`v${APP_VERSION}`}
          onClick={() => toast(`流光记账 v${APP_VERSION} · 数据保存于本机并支持云端同步`, 'info')}
        />
      </Group>
      <p className="foot-note">
        {cloudSession ? '数据已加密保存于本机并自动同步至云端账号' : '未登录时数据仅保存在本机，登录后可多设备同步'}
      </p>
      <LedgerSheet open={ledgerOpen} onClose={() => setLedgerOpen(false)} />
      <CloudSheet open={cloudOpen} onClose={() => setCloudOpen(false)} />
      <UpdateDialog info={updateInfo} onClose={() => setUpdateInfo(null)} />
      <LegalReaderSheet kind={legalKind} onClose={() => setLegalKind(null)} />
    </div>
  );
}
