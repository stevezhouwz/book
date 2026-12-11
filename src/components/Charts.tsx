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
  const padX = 8;
  const padY = 8;
  const n = values.length;
  if (n < 2) return null;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => ({
    x: padX + (i / (n - 1)) * (w - padX * 2),
    y: h - padY - (Math.max(0, v) / max) * (h - padY * 2),
  }));

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const mx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${mx} ${p0.y.toFixed(1)}, ${mx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  const area = `${d} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z`;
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
  avg,
}: {
  data: { label: string; value: number }[];
  color: string;
  selected: number | null;
  onSelect: (i: number | null) => void;
  labelEvery?: number;
  avg?: number;
}) {
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1);
  const avgPct = avg != null && avg > 0 ? Math.min(96, (avg / max) * 100) : null;
  return (
    <div className="bars-wrap">
      {avgPct !== null && <div className="bars-avg" style={{ bottom: `calc(${avgPct}% * 0.86 + 20px)` }} aria-hidden="true" />}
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
                  height: d.value !== 0 ? `max(${(Math.abs(d.value) / max) * 100}%, 4px)` : 0,
                  background: d.value < 0 ? 'var(--expense)' : color,
                  animationDelay: `${Math.min(i * 14, 220)}ms`,
                }}
              />
            </div>
            <span className="bar-label">{i % labelEvery === 0 || i === data.length - 1 ? d.label : ''}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 资产变化折线图（净资产 / 总资产 / 总负债） */
export function TrendLine({
  points,
  color = '#059669',
  selected,
  onSelect,
  labelEvery = 1,
}: {
  points: { label: string; value: number }[];
  color?: string;
  selected: number | null;
  onSelect: (i: number | null) => void;
  labelEvery?: number;
}) {
  const gid = useId().replace(/:/g, '');
  const w = 320;
  const h = 128;
  const padX = 8;
  const padY = 14;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 1);
  const span = Math.max(max - min, 1);
  const coords = points.map((p, i) => ({
    x: points.length > 1 ? padX + (i / (points.length - 1)) * (w - padX * 2) : w / 2,
    y: h - padY - ((p.value - min) / span) * (h - padY * 2),
  }));

  let d = coords.length ? `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}` : '';
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const mx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${mx} ${p0.y.toFixed(1)}, ${mx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  const area = coords.length ? `${d} L ${coords[coords.length - 1].x} ${h} L ${coords[0].x} ${h} Z` : '';
  const activeIdx = selected ?? coords.length - 1;
  const activePt = coords[activeIdx];

  return (
    <div className="trend-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} className="trend-svg" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`tl-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} stroke="var(--line)" strokeDasharray="3 3" />
        <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="var(--line)" strokeDasharray="3 3" />
        <line x1="0" y1={h * 0.75} x2={w} y2={h * 0.75} stroke="var(--line)" strokeDasharray="3 3" />
        {area && <path d={area} fill={`url(#tl-${gid})`} />}
        {d && <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
        {activePt && (
          <>
            <circle cx={activePt.x} cy={activePt.y} r="4.5" fill="#fff" stroke={color} strokeWidth="2.5" />
          </>
        )}
      </svg>
      <div className="trend-labels">
        {points.map((p, i) => (
          <button
            key={i}
            className={cls('trend-lbl', selected === i && 'sel')}
            onClick={() => onSelect(selected === i ? null : i)}
          >
            {i % labelEvery === 0 || i === points.length - 1 ? p.label : ''}
          </button>
        ))}
      </div>
    </div>
  );
}
