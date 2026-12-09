import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { useApp } from '../lib/store';
import { useBack } from '../lib/back';
import { cls } from '../lib/utils';

export function ToastHost() {
  const t = useApp((s) => s.toastMsg);
  if (!t) return null;
  const Ico = t.kind === 'success' ? CircleCheck : t.kind === 'warn' ? TriangleAlert : t.kind === 'error' ? CircleAlert : Info;
  return (
    <div className={cls('toast', `toast-${t.kind}`)} key={t.id}>
      <Ico size={18} />
      <span>{t.msg}</span>
    </div>
  );
}

export function ConfirmHost() {
  const req = useApp((s) => s.confirmReq);
  useBack(!!req, () => req?.resolve(false));
  if (!req) return null;
  return (
    <div className="dialog-root" role="alertdialog" aria-modal="true" aria-label={req.title}>
      <div className="dialog-backdrop" onClick={() => req.resolve(false)} />
      <div className="dialog card">
        <h3>{req.title}</h3>
        {req.message && <p>{req.message}</p>}
        <div className="dialog-actions">
          <button className="btn btn-ghost" onClick={() => req.resolve(false)}>
            取消
          </button>
          <button className={cls('btn', req.danger ? 'btn-danger' : 'btn-primary')} onClick={() => req.resolve(true)}>
            {req.okText ?? '确定'}
          </button>
        </div>
      </div>
    </div>
  );
}
