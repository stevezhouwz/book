import { useId, type ReactNode } from 'react';
import { cls } from '../lib/utils';

/** 平滑贝塞尔曲线面积图（Apple Stocks / Copilot 风格） */
export function SplineArea({
  values,
  color = '#2563EB',
  height = 68,
  className,
}: {
  values: number[];
  color?: string;
  height?: number;
  className?: string;
}) {
  const gid = useId().replace(/:/g, '');
  const w = 320;
  const h = height;
  const padY = 8;
  const n = values.length;
  if (n < 2) return null;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => ({
    x: (i / (n - 1)) * w,
    y: h - padY - (v / max) * (h - padY * 2),
  }));

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const mx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${mx} ${p0.y.toFixed(1)}, ${mx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  const area = `${d} L ${w} ${h} L 0 ${h} Z`;
  const last = pts[pts.length - 1];

  return (
    <svg className={cls('spline', className)} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`sg-${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sg-${gid})`} className="spline-area" />
      <path d={d} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="spline-line" />
      <circle cx={last.x} cy={last.y} r="4" fill={color} className="spline-dot" />
      <circle cx={last.x} cy={last.y} r="9" fill={color} className="spline-pulse" />
    </svg>
  );
}

export function Donut({
  items,
  size = 176,
  thickness = 20,
  children,
}: {
  items: { value: number; color: string }[];
  size?: number;
  thickness?: number;
  children?: ReactNode;
}) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const total = items.reduce((s, x) => s + x.value, 0);
  const center = size / 2;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle cx={center} cy={center} r={r} fill="none" stroke="var(--fill)" strokeWidth={thickness} />
        {total > 0 &&
          items.map((it, i) => {
            const len = (it.value / total) * c;
            const gap = items.length > 1 ? Math.min(2.5, len / 2) : 0;
            const el = (
              <circle
                key={i}
                className="donut-seg"
                cx={center}
                cy={center}
                r={r}
                fill="none"
                stroke={it.color}
                strokeWidth={thickness}
                strokeDasharray={`${Math.max(len - gap, 0.01)} ${c}`}
                strokeDashoffset={-acc}
                transform={`rotate(-90 ${center} ${center})`}
              />
            );
            acc += len;
            return el;
          })}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
}

export function Bars({
  data,
  color,
  selected,
  onSelect,
  labelEvery = 1,
}: {
  data: { label: string; value: number }[];
  color: string;
  selected: number | null;
  onSelect: (i: number | null) => void;
  labelEvery?: number;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="bars">
      {data.map((d, i) => (
        <button
          key={i}
          className={cls('bar-col', selected === i && 'sel', selected !== null && selected !== i && 'dim')}
          onClick={() => onSelect(selected === i ? null : i)}
        >
          <div className="bar-track">
            <div
              className="bar"
              style={{
                height: d.value ? `max(${(d.value / max) * 100}%, 4px)` : 0,
                background: color,
                animationDelay: `${Math.min(i * 14, 220)}ms`,
              }}
            />
          </div>
          <span className="bar-label">{i % labelEvery === 0 || i === data.length - 1 ? d.label : ''}</span>
        </button>
      ))}
    </div>
  );
}
