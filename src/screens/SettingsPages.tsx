import { useEffect, useState } from 'react';
import { Fingerprint, Monitor, Moon, Sun } from 'lucide-react';
import { useApp } from '../lib/store';
import { Group, PageShell, Row, Segmented, Switch } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { PatternLock } from '../components/PatternLock';
import { CURRENCIES } from '../lib/defaults';
import { biometricAuth, biometricAvailable } from '../lib/platform';
import { cls, hashText } from '../lib/utils';
import type { Settings } from '../lib/types';

export function AppearancePage() {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const themes: { v: Settings['theme']; l: string; I: typeof Sun }[] = [
    { v: 'system', l: '跟随系统', I: Monitor },
    { v: 'light', l: '浅色', I: Sun },
    { v: 'dark', l: '深色', I: Moon },
  ];
  const opacity = settings.glassOpacity ?? 0.62;
  const pct = Math.round(opacity * 100);
  const presets = [
    { l: '通透', v: 0.42 },
    { l: '标准', v: 0.62 },
    { l: '磨砂', v: 0.84 },
  ];

  return (
    <PageShell title="外观与玻璃">
      <div className="group-title">主题</div>
      <div className="theme-grid">
        {themes.map((t) => (
          <button key={t.v} className={cls('theme-opt card', settings.theme === t.v && 'active')} onClick={() => update({ theme: t.v })}>
            <div className={`theme-thumb ${t.v}`}>
              <i />
              <i />
              <i />
            </div>
            <span>
              <t.I size={14} /> {t.l}
            </span>
          </button>
        ))}
      </div>

      <div className="group-title">
        <span>液态玻璃透明度</span>
        <span className="num">{pct}%</span>
      </div>
      <div className="card pad glass-ctrl">
        <div className="glass-preview">
          <div className="glass-preview-card">
            <span>Liquid Glass 预览</span>
            <b className="num">{pct}%</b>
          </div>
        </div>
        <input
          type="range"
          className="range"
          aria-label="液态玻璃透明度"
          min={30}
          max={92}
          step={1}
          value={pct}
          onChange={(e) => update({ glassOpacity: Number(e.target.value) / 100 })}
        />
        <div className="chips">
          {presets.map((p) => (
            <button
              key={p.l}
              className={cls('pill', Math.abs(opacity - p.v) < 0.03 && 'active')}
              onClick={() => update({ glassOpacity: p.v })}
            >
              {p.l}
            </button>
          ))}
        </div>
      </div>

      <div className="group-title">货币符号</div>
      <div className="card pad">
        <div className="chips">
          {CURRENCIES.map((c) => (
            <button key={c} className={cls('pill pill-lg', settings.currency === c && 'active')} onClick={() => update({ currency: c })}>
              {c}
            </button>
          ))}
        </div>
      </div>
    </PageShell>
  );
}

export function SecurityPage() {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const { confirm, toast } = useApp.getState();
  const [setting, setSetting] = useState(false);
  const [bioOk, setBioOk] = useState(false);

  useEffect(() => {
    biometricAvailable().then(setBioOk);
  }, []);

  const toggleLock = async (v: boolean) => {
    if (v) setSetting(true);
    else if (await confirm({ title: '关闭安全锁？', message: '关闭后打开 App 无需验证', okText: '关闭' })) {
      update({ lockEnabled: false, patternHash: '', biometric: false });
      toast('已关闭安全锁');
    }
  };

  const toggleBio = async (v: boolean) => {
    if (v) {
      if (!(await biometricAuth('验证以开启生物识别解锁'))) return toast('验证未通过', 'warn');
    }
    update({ biometric: v });
  };

  return (
    <PageShell title="安全锁">
      <Group>
        <Row title="手势密码" sub="打开 App 时需要验证" right={<Switch on={settings.lockEnabled} onChange={toggleLock} />} />
        {settings.lockEnabled && <Row title="修改手势密码" onClick={() => setSetting(true)} />}
      </Group>
      {settings.lockEnabled && (
        <>
          <Group>
            <Row
              title={
                <span className="inline-ico">
                  <Fingerprint size={17} /> 指纹 / 面容解锁
                </span>
              }
              sub={bioOk ? '优先使用生物识别快速解锁' : '当前设备不支持或未录入生物识别'}
              right={<Switch on={settings.biometric && bioOk} onChange={(v) => (bioOk ? toggleBio(v) : toast('当前设备不可用', 'warn'))} />}
            />
          </Group>
          <div className="group-title">切到后台后自动锁定</div>
          <Segmented
            value={String(settings.lockDelay)}
            options={[
              { value: '0', label: '立即' },
              { value: '60', label: '1 分钟' },
              { value: '300', label: '5 分钟' },
              { value: '1800', label: '30 分钟' },
            ]}
            onChange={(v) => update({ lockDelay: Number(v) })}
          />
        </>
      )}
      <SetPatternSheet open={setting} onClose={() => setSetting(false)} />
    </PageShell>
  );
}

function SetPatternSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const update = useApp((s) => s.updateSettings);
  const toast = useApp((s) => s.toast);
  const [first, setFirst] = useState<string | null>(null);
  const [msg, setMsg] = useState('请绘制解锁图案，至少连接 4 个点');
  const [status, setStatus] = useState<'idle' | 'error' | 'success'>('idle');

  useEffect(() => {
    if (open) {
      setFirst(null);
      setMsg('请绘制解锁图案，至少连接 4 个点');
      setStatus('idle');
    }
  }, [open]);

  const flash = (s: 'error' | 'success', m: string) => {
    setStatus(s);
    setMsg(m);
    setTimeout(() => setStatus('idle'), 650);
  };

  const onComplete = async (p: number[]) => {
    if (p.length < 4) return flash('error', '至少连接 4 个点，请重试');
    const code = p.join('');
    if (!first) {
      setFirst(code);
      flash('success', '请再次绘制以确认');
      return;
    }
    if (first !== code) {
      setFirst(null);
      return flash('error', '两次图案不一致，请重新绘制');
    }
    update({ lockEnabled: true, patternHash: await hashText(code) });
    toast('手势密码设置成功', 'success');
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="设置手势密码">
      <div className="pattern-setup">
        <p className={cls('pattern-msg', status === 'error' && 'neg')}>{msg}</p>
        <PatternLock onComplete={onComplete} status={status} />
      </div>
    </Sheet>
  );
}
