import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { useBack } from '../lib/back';
import { cls } from '../lib/utils';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** 底部弹出面板：支持下拉关闭、系统返回键关闭 */
export function Sheet({ open, onClose, title, right, children, className }: Props) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dy, setDy] = useState(0);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      setDy(0);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    setDy(0);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 250);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useBack(open, onClose);

  if (!mounted) return null;

  const onStart = (e: TouchEvent) => (startY.current = e.touches[0].clientY);
  const onMove = (e: TouchEvent) => {
    if (startY.current == null) return;
    setDy(Math.max(0, e.touches[0].clientY - startY.current));
  };
  const onEnd = () => {
    if (dy > 90) onClose();
    else setDy(0);
    startY.current = null;
  };

  return createPortal(
    <div
      className={cls('sheet-root', closing ? 'closing' : 'opening')}
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : '面板'}
    >
      <div className="sheet-backdrop" onClick={onClose} />
      <div
        className={cls('sheet', className)}
        style={dy ? { transform: `translate3d(0, ${dy}px, 0)`, animation: 'none', transition: 'none' } : undefined}
      >
        <div className="sheet-drag" onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}>
          <div className="sheet-handle" />
          {(title || right) && (
            <div className="sheet-head">
              <span className="sheet-title">{title}</span>
              {right && <div className="sheet-right">{right}</div>}
            </div>
          )}
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
