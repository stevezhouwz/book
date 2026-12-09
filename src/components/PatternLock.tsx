import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { cls, haptic } from '../lib/utils';

type Status = 'idle' | 'error' | 'success';

/** 3x3 手势密码 */
export function PatternLock({
  onComplete,
  status = 'idle',
  size = 264,
}: {
  onComplete: (pattern: number[]) => void;
  status?: Status;
  size?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pathRef = useRef<number[]>([]);
  const [path, setPath] = useState<number[]>([]);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const drawing = useRef(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout>>();

  const cell = size / 3;
  const pts = Array.from({ length: 9 }, (_, i) => ({ x: (i % 3) * cell + cell / 2, y: Math.floor(i / 3) * cell + cell / 2 }));

  useEffect(() => () => clearTimeout(clearTimer.current), []);

  const local = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size, y: ((e.clientY - r.top) / r.height) * size };
  };

  const tryAdd = (p: { x: number; y: number }) => {
    const cur = pathRef.current;
    for (let i = 0; i < 9; i++) {
      if (cur.includes(i)) continue;
      if (Math.hypot(pts[i].x - p.x, pts[i].y - p.y) < cell * 0.34) {
        const last = cur[cur.length - 1];
        if (last !== undefined) {
          // 自动补上经过的中间点
          const mx = (last % 3) + (i % 3), my = Math.floor(last / 3) + Math.floor(i / 3);
          if (mx % 2 === 0 && my % 2 === 0) {
            const mid = (my / 2) * 3 + mx / 2;
            if (!cur.includes(mid)) cur.push(mid);
          }
        }
        cur.push(i);
        haptic(10);
        setPath([...cur]);
        return;
      }
    }
  };

  const onDown = (e: PointerEvent) => {
    clearTimeout(clearTimer.current);
    ref.current?.setPointerCapture(e.pointerId);
    drawing.current = true;
    pathRef.current = [];
    setPath([]);
    const p = local(e);
    setCursor(p);
    tryAdd(p);
  };
  const onMove = (e: PointerEvent) => {
    if (!drawing.current) return;
    const p = local(e);
    setCursor(p);
    tryAdd(p);
  };
  const onUp = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setCursor(null);
    const p = pathRef.current;
    if (p.length) onComplete([...p]);
    clearTimer.current = setTimeout(() => {
      pathRef.current = [];
      setPath([]);
    }, 650);
  };

  const last = path[path.length - 1];
  return (
    <div
      ref={ref}
      className={cls('pattern', `pattern-${status}`)}
      style={{ width: size, height: size }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        {path.length > 1 && (
          <polyline points={path.map((i) => `${pts[i].x},${pts[i].y}`).join(' ')} className="pattern-line" />
        )}
        {cursor && last !== undefined && (
          <line x1={pts[last].x} y1={pts[last].y} x2={cursor.x} y2={cursor.y} className="pattern-line" />
        )}
        {pts.map((p, i) => {
          const on = path.includes(i);
          return (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r={cell * 0.3} className={cls('pattern-ring', on && 'on')} />
              <circle cx={p.x} cy={p.y} r={on ? 9 : 6} className={cls('pattern-dot', on && 'on')} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
