import { cls } from '../lib/utils';

/** 旗舰金融风金额排版：整数主字号 + 小数轻字号 */
export function Amount({
  cents,
  currency = '',
  sign = false,
  masked = false,
  className,
}: {
  cents: number;
  currency?: string;
  sign?: boolean;
  masked?: boolean;
  className?: string;
}) {
  if (masked) {
    return (
      <span className={cls('amt num', className)}>
        {currency && <em className="amt-cur">{currency}</em>}
        ****
      </span>
    );
  }
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const intPart = Math.floor(abs / 100).toLocaleString('en-US');
  const decPart = String(abs % 100).padStart(2, '0');
  const prefix = neg ? '-' : sign && cents > 0 ? '+' : '';

  return (
    <span className={cls('amt num', className)}>
      {prefix}
      {currency && <em className="amt-cur">{currency}</em>}
      <span className="amt-int">{intPart}</span>
      <span className="amt-dec">.{decPart}</span>
    </span>
  );
}
