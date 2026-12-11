import { Download, RefreshCw, Sparkles } from 'lucide-react';
import { APP_VERSION, detectPlatform, dismissVersion, type ReleaseInfo } from '../lib/updater';

export function UpdateDialog({
  info,
  onClose,
}: {
  info: ReleaseInfo | null;
  onClose: () => void;
}) {
  if (!info) return null;
  const platform = detectPlatform();

  const handleAction = async () => {
    if (platform === 'web') {
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        const regs = await navigator.serviceWorker?.getRegistrations();
        if (regs) await Promise.all(regs.map((r) => r.update()));
      } catch {
        // ignore
      }
      window.location.reload();
      return;
    }
    const url = platform === 'android' ? info.androidUrl : info.iosUrl;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleLater = () => {
    dismissVersion(info.version);
    onClose();
  };

  return (
    <div className="dialog-root" role="dialog" aria-modal="true" aria-label="发现新版本">
      <div className="dialog-backdrop" onClick={handleLater} />
      <div className="dialog card update-dialog">
        <div className="update-badge">
          <Sparkles size={15} />
          <span>发现新版本</span>
        </div>
        <h3>
          v{APP_VERSION} → v{info.version}
        </h3>
        {info.publishedAt && <p className="muted small update-date">发布于 {info.publishedAt}</p>}
        <div className="update-notes">{info.notes}</div>
        <div className="dialog-actions">
          <button className="btn btn-ghost" onClick={handleLater}>
            稍后再说
          </button>
          <button className="btn btn-primary" onClick={handleAction}>
            {platform === 'web' ? (
              <>
                <RefreshCw size={15} /> 立即刷新更新
              </>
            ) : platform === 'android' ? (
              <>
                <Download size={15} /> 下载安装包 (.apk)
              </>
            ) : (
              <>
                <Download size={15} /> 前往更新 (.ipa)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
