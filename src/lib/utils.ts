import dayjs from 'dayjs';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/** 分 -> "1,234.50" */
export function fmt(cents: number, opts: { sign?: boolean; decimals?: boolean } = {}) {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  let s = Math.floor(abs / 100).toLocaleString('en-US');
  if (opts.decimals !== false) s += '.' + String(abs % 100).padStart(2, '0');
  if (neg) return '-' + s;
  if (opts.sign && cents > 0) return '+' + s;
  return s;
}

/** 图表坐标轴用的紧凑格式 */
export function compact(cents: number) {
  const v = Math.abs(cents) / 100;
  if (v >= 1e8) return (v / 1e8).toFixed(1).replace(/\.0$/, '') + '亿';
  if (v >= 1e4) return (v / 1e4).toFixed(1).replace(/\.0$/, '') + '万';
  return String(Math.round(v));
}

export const now = () => dayjs().format('YYYY-MM-DD HH:mm');
export const today = () => dayjs().format('YYYY-MM-DD');
export const thisMonth = () => dayjs().format('YYYY-MM');

export const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function dayLabel(date: string) {
  const d = dayjs(date);
  const t = dayjs();
  if (d.isSame(t, 'day')) return '今天';
  if (d.isSame(t.subtract(1, 'day'), 'day')) return '昨天';
  const base = d.isSame(t, 'year') ? d.format('M月D日') : d.format('YYYY年M月D日');
  return `${base} ${WEEK[d.day()]}`;
}

/** 计算器表达式求值：支持 + -，返回分 */
export function evalExpr(expr: string): number {
  const tokens = expr.match(/[+-]?[^+-]+/g) || [];
  let total = 0;
  for (const t of tokens) {
    const n = parseFloat(t);
    if (!isNaN(n)) total += Math.round(n * 100);
  }
  return total;
}

export function centsToInput(cents: number) {
  const s = (cents / 100).toFixed(2);
  return s.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

/** 规范化金额输入：最多 10 位整数（99亿）+ 2 位小数，防止超大数溢出精度 */
export function clampMoneyInput(raw: string, allowNegative = false) {
  let s = raw.replace(allowNegative ? /[^\d.-]/g : /[^\d.]/g, '');
  const neg = allowNegative && s.startsWith('-');
  s = s.replace(/-/g, '');
  const parts = s.split('.');
  const intPart = parts[0].slice(0, 10);
  const decPart = parts.length > 1 ? '.' + parts.slice(1).join('').slice(0, 2) : '';
  return (neg ? '-' : '') + intPart + decPart;
}

export async function hashText(text: string): Promise<string> {
  const input = 'lumen-ledger::' + text;
  try {
    if (crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* fallthrough */
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return 'f' + (h >>> 0).toString(16);
}

export function haptic(ms = 8) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
}

export const cls = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
