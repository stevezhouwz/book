import { useEffect, useRef, useState } from 'react';
import { cls } from '../lib/utils';

/** 旗舰金融风金额排版：整数主字号 + 小数轻字号（支持主视觉平滑数字滚动） */
export function Amount({
  cents,
  currency = '',
  sign = false,
  masked = false,
  animate = false,
  className,
}: {
  cents: number;
  currency?: string;
  sign?: boolean;
  masked?: boolean;
  animate?: boolean;
  className?: string;
}) {
  const [shown, setShown] = useState(cents);
  const prevRef = useRef(cents);

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!animate || masked || reduce || prevRef.current === cents) {
      prevRef.current = cents;
      setShown(cents);
      return;
    }
    const from = prevRef.current;
    const to = cents;
    prevRef.current = cents;
    const dur = 320;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(from + (to - from) * ease));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [cents, animate, masked]);

  if (masked) {
    return (
      <span className={cls('amt num', className)}>
        {currency && <em className="amt-cur">{currency}</em>}
        ****
      </span>
    );
  }

  const val = animate ? shown : cents;
  const neg = val < 0;
  const abs = Math.abs(Math.round(val));
  const intPart = Math.floor(abs / 100).toLocaleString('en-US');
  const decPart = String(abs % 100).padStart(2, '0');
  const prefix = neg ? '-' : sign && val > 0 ? '+' : '';

  return (
    <span className={cls('amt num', className)}>
      {prefix}
      {currency && <em className="amt-cur">{currency}</em>}
      <span className="amt-int">{intPart}</span>
      <span className="amt-dec">.{decPart}</span>
    </span>
  );
}
