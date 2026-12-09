import dayjs from 'dayjs';
import type { Frequency, Recurring, Transaction } from './types';
import { uid } from './utils';

export const FREQ_LABEL: Record<Frequency, string> = {
  daily: '每天',
  weekly: '每周',
  monthly: '每月',
  yearly: '每年',
};

export function advance(date: string, f: Frequency) {
  const d = dayjs(date);
  const n = f === 'daily' ? d.add(1, 'day') : f === 'weekly' ? d.add(1, 'week') : f === 'monthly' ? d.add(1, 'month') : d.add(1, 'year');
  return n.format('YYYY-MM-DD');
}

/** 为所有到期的周期规则生成流水，并返回推进后的规则 */
export function runRecurring(rules: Recurring[], todayStr: string, validAccounts: Set<string>) {
  const txs: Transaction[] = [];
  const updated: Recurring[] = [];
  for (const r of rules) {
    if (!r.enabled || !validAccounts.has(r.accountId)) continue;
    let next = r.nextDate;
    let n = 0;
    while (next <= todayStr && (!r.endDate || next <= r.endDate) && n < 400) {
      txs.push({
        id: uid(),
        type: r.type,
        amount: r.amount,
        categoryId: r.type === 'transfer' ? null : r.categoryId,
        accountId: r.accountId,
        toAccountId: r.type === 'transfer' ? r.toAccountId : null,
        date: `${next} 09:00`,
        note: r.note,
        recurringId: r.id,
        createdAt: Date.now() + n,
      });
      next = advance(next, r.frequency);
      n++;
    }
    if (n > 0) updated.push({ ...r, nextDate: next });
  }
  return { txs, updated };
}
