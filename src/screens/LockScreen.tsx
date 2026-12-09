import { useEffect, useState } from 'react';
import { Fingerprint } from 'lucide-react';
import { useApp } from '../lib/store';
import { PatternLock } from '../components/PatternLock';
import { Logo } from '../components/Logo';
import { biometricAuth } from '../lib/platform';
import { cls, hashText } from '../lib/utils';

export function LockScreen() {
  const settings = useApp((s) => s.settings);
  const setLocked = useApp((s) => s.setLocked);
  const [status, setStatus] = useState<'idle' | 'error' | 'success'>('idle');
  const [msg, setMsg] = useState('请绘制手势密码解锁');
  const [fails, setFails] = useState(0);
  const [wait, setWait] = useState(0);

  const unlock = () => {
    setStatus('success');
    setTimeout(() => setLocked(false), 180);
  };

  const bio = async () => {
    if (await biometricAuth()) unlock();
  };

  useEffect(() => {
    if (settings.biometric) bio();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const onComplete = async (p: number[]) => {
    if (wait > 0) return;
    if ((await hashText(p.join(''))) === settings.patternHash) return unlock();
    const n = fails + 1;
    setFails(n);
    setStatus('error');
    if (n >= 5) {
      setWait(30);
      setFails(0);
      setMsg('错误次数过多');
    } else setMsg(`手势错误，还可尝试 ${5 - n} 次`);
    setTimeout(() => setStatus('idle'), 650);
  };

  return (
    <div className="lock">
      <div className="lock-top">
        <Logo size={64} />
        <h2>流光记账</h2>
        <p className={cls(status === 'error' && 'neg')}>{wait > 0 ? `请 ${wait} 秒后重试` : msg}</p>
      </div>
      <div className={cls(wait > 0 && 'disabled')}>
        <PatternLock onComplete={onComplete} status={status} />
      </div>
      {settings.biometric && (
        <button className="lock-bio" onClick={bio}>
          <Fingerprint size={22} />
          使用生物识别解锁
        </button>
      )}
    </div>
  );
}
