import { useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, LogOut, RefreshCw } from 'lucide-react';
import dayjs from 'dayjs';
import { Sheet } from './Sheet';
import { Segmented } from './ui';
import { useApp } from '../lib/store';
import { cloudDownload, cloudSignIn, cloudSignUp } from '../lib/cloud';
import { haptic } from '../lib/utils';

export function CloudSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useApp((s) => s.cloudSession);
  const syncing = useApp((s) => s.syncing);
  const lastSyncAt = useApp((s) => s.lastSyncAt);
  const txCount = useApp((s) => s.data.transactions.length);
  const { setCloudSession, syncNow, confirm, toast } = useApp.getState();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAuth = async () => {
    const em = email.trim();
    if (!em || !em.includes('@')) return toast('请输入正确的邮箱地址', 'warn');
    if (password.length < 6) return toast('密码至少需要 6 位', 'warn');
    setBusy(true);
    try {
      const s = mode === 'login' ? await cloudSignIn(em, password) : await cloudSignUp(em, password);
      setCloudSession(s);
      haptic(12);
      if (mode === 'signup') {
        await syncNow('upload');
        toast('注册成功，已将本地数据上传到云端', 'success');
      } else {
        const remote = await cloudDownload(s);
        if (!remote.payload) {
          await syncNow('upload');
          toast('登录成功，已初始化云端备份', 'success');
        } else if (txCount === 0) {
          await syncNow('download');
          toast(`登录成功，已同步云端 ${remote.payload.transactions.length} 笔账单`, 'success');
        } else {
          const remoteCount = remote.payload.transactions.length;
          const merge = await confirm({
            title: '发现云端账本数据',
            message: `云端已有 ${remoteCount} 笔账单，本地有 ${txCount} 笔。选择「合并同步」可保留两端所有账单；选择「保持当前」可稍后手动上传或覆盖。`,
            okText: '合并同步',
          });
          if (merge) {
            await syncNow('merge');
            toast('已合并本地与云端数据', 'success');
          } else {
            toast('登录成功', 'success');
          }
        }
      }
      setPassword('');
    } catch (e) {
      toast(String((e as Error)?.message ?? e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const runSync = async (kind: 'upload' | 'download' | 'merge') => {
    if (kind === 'download') {
      const ok = await confirm({
        title: '从云端恢复并覆盖本地？',
        message: '本地未上传的改动将被云端数据替换，建议不确定时使用「智能合并」。',
        okText: '确认拉取',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await syncNow(kind);
      haptic(10);
      toast(
        kind === 'upload' ? '已上传最新数据到云端' : kind === 'download' ? '已从云端拉取最新数据' : '已完成双向合并同步',
        'success',
      );
    } catch (e) {
      toast(String((e as Error)?.message ?? e), 'error');
    }
  };

  const logout = async () => {
    const ok = await confirm({
      title: '退出云同步账号？',
      message: '退出后本地账单数据仍会保留在当前设备上。',
      okText: '退出登录',
    });
    if (!ok) return;
    setCloudSession(null);
    toast('已退出账号');
  };

  return (
    <Sheet open={open} onClose={onClose} title={session ? '云同步账号' : '登录 / 注册云同步'}>
      {!session ? (
        <div className="form">
          <Segmented
            value={mode}
            options={[
              { value: 'login', label: '账号登录' },
              { value: 'signup', label: '注册新账号' },
            ]}
            onChange={setMode}
          />
          <label className="field">
            <span>邮箱</span>
            <input
              type="email"
              value={email}
              placeholder="name@example.com"
              autoComplete="email"
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span>密码（至少 6 位）</span>
            <input
              type="password"
              value={password}
              placeholder="请输入密码"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button className="btn btn-primary block" disabled={busy} onClick={handleAuth}>
            {busy ? '处理中…' : mode === 'login' ? '登录并同步' : '注册并开启云同步'}
          </button>
          <p className="page-tip center">
            登录后，记账数据将通过加密通道同步至你的私人云端空间，换手机或网页端登录即可自动恢复。
          </p>
        </div>
      ) : (
        <div className="form">
          <div className="cloud-card card">
            <span className="cloud-ico">
              <Cloud size={22} />
            </span>
            <div className="cloud-info">
              <b>{session.user.email}</b>
              <span>
                {syncing
                  ? '正在同步中…'
                  : lastSyncAt
                    ? `上次同步：${dayjs(lastSyncAt).format('MM-DD HH:mm')}`
                    : '已开启自动云端同步'}
              </span>
            </div>
          </div>

          <div className="cloud-actions">
            <button className="btn btn-primary block" disabled={syncing} onClick={() => runSync('merge')}>
              <RefreshCw size={16} /> 智能双向合并同步
            </button>
            <div className="field-grid">
              <button className="btn btn-ghost" disabled={syncing} onClick={() => runSync('upload')}>
                <CloudUpload size={16} /> 上传覆盖云端
              </button>
              <button className="btn btn-ghost" disabled={syncing} onClick={() => runSync('download')}>
                <CloudDownload size={16} /> 拉取覆盖本地
              </button>
            </div>
          </div>

          <button className="btn btn-danger-soft block" disabled={syncing} onClick={logout}>
            <LogOut size={16} /> 退出登录
          </button>
        </div>
      )}
    </Sheet>
  );
}
