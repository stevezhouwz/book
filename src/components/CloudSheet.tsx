import { useEffect, useRef, useState } from 'react';
import { Camera, Cloud, CloudDownload, CloudUpload, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import dayjs from 'dayjs';
import { Sheet } from './Sheet';
import { Segmented } from './ui';
import { Avatar, AVATAR_PRESETS, compressAvatarFile } from './Avatar';
import { useApp } from '../lib/store';
import { cloudDeleteBackup, cloudDownload, cloudSignIn, cloudSignUp, getAuthLockRemaining } from '../lib/cloud';
import { haptic } from '../lib/utils';

export function CloudSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useApp((s) => s.cloudSession);
  const syncing = useApp((s) => s.syncing);
  const lastSyncAt = useApp((s) => s.lastSyncAt);
  const settings = useApp((s) => s.settings);
  const txCount = useApp((s) => s.data.transactions.length);
  const { setCloudSession, syncNow, flushSync, updateSettings, confirm, toast } = useApp.getState();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [lockSec, setLockSec] = useState(() => getAuthLockRemaining());
  const [nick, setNick] = useState(settings.nickname || '流光记账用户');
  const fileRef = useRef<HTMLInputElement>(null);
  const pwdRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setNick(settings.nickname || '流光记账用户');
      setLockSec(getAuthLockRemaining());
    }
  }, [open, settings.nickname]);

  useEffect(() => {
    if (lockSec <= 0) return;
    const t = setInterval(() => setLockSec(getAuthLockRemaining()), 1000);
    return () => clearInterval(t);
  }, [lockSec]);

  const saveNickname = () => {
    const clean = nick.trim() || '流光记账用户';
    setNick(clean);
    if (clean !== settings.nickname) {
      updateSettings({ nickname: clean });
      toast('昵称已更新', 'success');
    }
  };

  const onPickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const dataUrl = await compressAvatarFile(f);
      updateSettings({ avatar: dataUrl });
      haptic(10);
      toast('头像已更新', 'success');
    } catch (err) {
      toast(String((err as Error)?.message ?? err), 'error');
    }
  };

  const handleAuth = async () => {
    const rem = getAuthLockRemaining();
    if (rem > 0) {
      setLockSec(rem);
      return toast(`尝试次数过多，请 ${rem} 秒后再试`, 'warn');
    }
    const em = email.trim();
    if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return toast('请输入正确的邮箱地址', 'warn');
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
      setPassword('');
      setLockSec(getAuthLockRemaining());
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
      message: '退出前将自动把最新本地数据同步到云端，退出后本地账单仍会保留在当前设备上。',
      okText: '同步并退出',
    });
    if (!ok) return;
    try {
      await flushSync();
    } catch {
      // 即使离线也允许退出
    }
    setCloudSession(null);
    toast('已退出账号');
  };

  const deleteCloudAccount = async () => {
    if (!session) return;
    const ok = await confirm({
      title: '注销账号并删除云端数据？',
      message: '此操作将永久删除你在云端保存的所有账单备份并退出登录（本机数据不受影响）。如需彻底注销注册邮箱，可发送邮件至 871495272@qq.com 处理。',
      okText: '确认删除云端数据',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await cloudDeleteBackup(session);
      setCloudSession(null);
      toast('已清空云端数据并退出账号', 'success');
    } catch (e) {
      toast(String((e as Error)?.message ?? e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={session ? '个人资料与云同步' : '个人资料与登录'}>
      <div className="form">
        <div className="profile-editor card">
          <div className="profile-edit-top">
            <button
              type="button"
              className="avatar-pick-btn"
              onClick={() => fileRef.current?.click()}
              title="更换头像"
            >
              <Avatar avatar={settings.avatar} nickname={nick} size={56} />
              <span className="avatar-cam">
                <Camera size={12} />
              </span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickAvatar} />
            <div className="profile-nick-wrap">
              <span className="profile-nick-label">昵称</span>
              <div className="profile-nick-row">
                <input
                  type="text"
                  maxLength={20}
                  value={nick}
                  placeholder="流光记账用户"
                  onChange={(e) => setNick(e.target.value)}
                  onBlur={saveNickname}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                />
              </div>
            </div>
          </div>
          <div className="avatar-presets">
            {AVATAR_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`avatar-preset-opt ${settings.avatar === p.id ? 'active' : ''}`}
                onClick={() => {
                  updateSettings({ avatar: p.id });
                  haptic(8);
                }}
                aria-label={p.label}
              >
                <Avatar avatar={p.id} nickname={nick} size={34} />
              </button>
            ))}
            <button
              type="button"
              className="avatar-upload-pill"
              onClick={() => fileRef.current?.click()}
            >
              相册上传
            </button>
          </div>
        </div>

        {!session ? (
          <>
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
                enterKeyHint="next"
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    pwdRef.current?.focus();
                  }
                }}
              />
            </label>
            <label className="field">
              <span>密码（至少 6 位）</span>
              <input
                ref={pwdRef}
                type="password"
                value={password}
                placeholder="请输入密码"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                enterKeyHint="go"
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !busy && lockSec <= 0) {
                    e.preventDefault();
                    handleAuth();
                  }
                }}
              />
            </label>
            <button className="btn btn-primary block" disabled={busy || lockSec > 0} onClick={handleAuth}>
              {lockSec > 0
                ? `安全限制中 (${lockSec}s)`
                : busy
                  ? '处理中…'
                  : mode === 'login'
                    ? '登录并同步'
                    : '注册并开启云同步'}
            </button>
            <p className="page-tip center security-tip">
              <ShieldCheck size={13} /> 已启用服务端限流与防暴力破解保护，数据经加密通道同步
            </p>
          </>
        ) : (
          <>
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

            <button className="btn btn-danger-soft block" disabled={syncing || busy} onClick={logout}>
              <LogOut size={16} /> 退出登录
            </button>
            <button
              type="button"
              className="btn btn-ghost block"
              style={{ color: 'var(--expense)', fontSize: 13 }}
              disabled={syncing || busy}
              onClick={deleteCloudAccount}
            >
              注销账号并删除云端数据
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
