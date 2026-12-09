import { useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../lib/store';
import { useBack } from '../lib/back';
import { cls, haptic } from '../lib/utils';
import { Icon } from '../lib/icons';

/** 二级页面外壳：右滑进入，返回动画 */
export function PageShell({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  const pop = useApp((s) => s.pop);
  const [leaving, setLeaving] = useState(false);
  const back = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(pop, 230);
  };
  useBack(!leaving, back);
  return (
    <div className={cls('page', leaving && 'leaving')}>
      <header className="page-head">
        <button className="icon-btn" onClick={back} aria-label="返回">
          <ChevronLeft size={24} />
        </button>
        <h1>{title}</h1>
        <div className="page-right">{right}</div>
      </header>
      <div className="page-body">{children}</div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={cls('seg', className)} role="tablist" style={{ '--n': options.length, '--i': idx } as CSSProperties}>
      <span className="seg-thumb" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          className={cls('seg-item', o.value === value && 'active')}
          onClick={() => {
            haptic();
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      className={cls('switch', on && 'on')}
      onClick={(e) => {
        e.stopPropagation();
        haptic();
        onChange(!on);
      }}
      role="switch"
      aria-checked={on}
    >
      <span />
    </button>
  );
}

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="group">
      {title && <div className="group-title">{title}</div>}
      <div className="group-body card">{children}</div>
    </section>
  );
}

export function Row({
  icon,
  color,
  title,
  sub,
  value,
  right,
  onClick,
  chevron = !!onClick,
  danger,
}: {
  icon?: string;
  color?: string;
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  danger?: boolean;
}) {
  return (
    <div className={cls('row', onClick && 'tappable', danger && 'danger')} onClick={onClick}>
      {icon && (
        <span className="row-icon" style={{ background: color ?? 'var(--accent)' }}>
          <Icon name={icon} size={17} />
        </span>
      )}
      <div className="row-main">
        <div className="row-title">{title}</div>
        {sub && <div className="row-sub">{sub}</div>}
      </div>
      {value != null && <div className="row-value">{value}</div>}
      {right}
      {chevron && <ChevronRight size={18} className="row-chev" />}
    </div>
  );
}

export function Empty({ icon = 'receipt', text, action }: { icon?: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={30} />
      </div>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Progress({ value, color }: { value: number; color?: string }) {
  const v = Math.max(0, Math.min(1, value));
  const over = value > 1;
  return (
    <div className="progress">
      <div
        className="progress-bar"
        style={{ width: `${v * 100}%`, background: over ? 'var(--expense)' : color ?? 'var(--accent-grad)' }}
      />
    </div>
  );
}
