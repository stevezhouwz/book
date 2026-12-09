import { useMemo } from 'react';
import { useApp } from '../lib/store';
import { CatIcon } from '../lib/icons';
import { Amount } from './Amount';
import type { Account, Category, Transaction } from '../lib/types';

export function useLookups() {
  const categories = useApp((s) => s.data.categories);
  const accounts = useApp((s) => s.data.accounts);
  return useMemo(
    () => ({
      cat: new Map<string, Category>(categories.map((c) => [c.id, c])),
      acc: new Map<string, Account>(accounts.map((a) => [a.id, a])),
    }),
    [categories, accounts],
  );
}

export function TxItem({ tx, onClick }: { tx: Transaction; onClick?: () => void }) {
  const { cat, acc } = useLookups();
  const cur = useApp((s) => s.settings.currency);
  const time = tx.date.slice(11, 16);
  const a = acc.get(tx.accountId);

  let icon = 'more', color = '#94A3B8', title = '', sub = '';
  if (tx.type === 'transfer') {
    icon = 'transfer';
    color = '#4676A6';
    title = tx.note || '转账';
    sub = `${a?.name ?? '?'} → ${acc.get(tx.toAccountId ?? '')?.name ?? '?'}`;
  } else {
    const c = tx.categoryId ? cat.get(tx.categoryId) : undefined;
    icon = c?.icon ?? 'more';
    color = c?.color ?? '#94A3B8';
    title = c?.name ?? '未分类';
    sub = [a?.name, tx.note].filter(Boolean).join(' · ');
  }

  return (
    <div className="tx" onClick={onClick}>
      <CatIcon icon={icon} color={color} />
      <div className="tx-main">
        <div className="tx-title">
          {title}
          {tx.recurringId && <span className="tag">周期</span>}
        </div>
        <div className="tx-sub">
          <span>{time}</span>
          {sub && <span className="tx-sub-text">{sub}</span>}
        </div>
      </div>
      <div className={`tx-amt ${tx.type}`}>
        <Amount cents={tx.type === 'expense' ? -tx.amount : tx.amount} currency={cur} sign={tx.type === 'income'} />
      </div>
    </div>
  );
}
