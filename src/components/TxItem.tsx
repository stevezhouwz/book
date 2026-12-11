import { useMemo, useRef, useState, type TouchEvent } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { CatIcon } from '../lib/icons';
import { Amount } from './Amount';
import { netExpense } from '../lib/stats';
import { cls, fmt, haptic } from '../lib/utils';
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

const ACTION_W = 120;

export function TxItem({ tx, onClick }: { tx: Transaction; onClick?: () => void }) {
  const { cat, acc } = useLookups();
  const cur = useApp((s) => s.settings.currency);
  const hideAmounts = useApp((s) => !!s.settings.hideAmounts);
  const { openEntry, deleteTx, confirm, toast } = useApp.getState();

  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; lock: '' | 'h' | 'v' } | null>(null);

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
    const p = c?.parentId ? cat.get(c.parentId) : undefined;
    icon = c?.icon ?? p?.icon ?? 'more';
    color = c?.color ?? p?.color ?? '#94A3B8';
    title = p && c ? `${p.name}-${c.name}` : c?.name ?? '未分类';
    sub = [a?.name, tx.note].filter(Boolean).join(' · ');
  }

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY, base: offset, lock: '' };
  };
  const onTouchMove = (e: TouchEvent) => {
    const s = start.current;
    if (!s) return;
    const t = e.touches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (!s.lock) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        s.lock = 'h';
        setDragging(true);
      } else if (Math.abs(dy) > 10) {
        s.lock = 'v';
        return;
      }
    }
    if (s.lock === 'h') {
      const next = Math.max(-ACTION_W, Math.min(0, s.base + dx));
      setOffset(next);
    }
  };
  const onTouchEnd = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.lock !== 'h') {
      setDragging(false);
      return;
    }
    setDragging(false);
    setOffset((prev) => (prev < -52 ? -ACTION_W : 0));
  };

  const handleDuplicate = () => {
    haptic();
    setOffset(0);
    openEntry({
      preset: {
        type: tx.type,
        amount: tx.amount,
        categoryId: tx.categoryId,
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
        ledgerId: tx.ledgerId,
        note: tx.note,
      },
    });
  };

  const handleDelete = async () => {
    haptic();
    setOffset(0);
    if (await confirm({ title: '删除这笔账单？', message: '删除后无法恢复', okText: '删除', danger: true })) {
      deleteTx(tx.id);
      toast('已删除');
    }
  };

  const swiped = offset < -2 || dragging;

  return (
    <div className={cls('tx-swipe', swiped && 'swiped')}>
      {swiped && (
        <div className="tx-actions">
          <button className="tx-act tx-act-dup" onClick={handleDuplicate} aria-label="再记一笔">
            <Copy size={16} />
            <span>再记</span>
          </button>
          <button className="tx-act tx-act-del" onClick={handleDelete} aria-label="删除">
            <Trash2 size={16} />
            <span>删除</span>
          </button>
        </div>
      )}
      <div
        className={cls('tx', dragging && 'dragging')}
        style={offset !== 0 ? { transform: `translateX(${offset}px)` } : undefined}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onClick={() => {
          if (offset !== 0) setOffset(0);
          else onClick?.();
        }}
      >
        <CatIcon icon={icon} color={color} />
        <div className="tx-main">
          <div className="tx-title">
            {title}
            {tx.recurringId && <span className="tag">周期</span>}
            {tx.type === 'expense' && tx.reimbursable && !tx.reimbursed && <span className="tag tag-warn">待报销</span>}
            {tx.type === 'expense' && tx.reimbursable && tx.reimbursed && <span className="tag tag-ok">已报销</span>}
            {tx.type === 'expense' && (tx.refundAmount ?? 0) > 0 && (
              <span className="tag tag-info">已退{hideAmounts ? '****' : fmt(tx.refundAmount ?? 0, { decimals: false })}</span>
            )}
          </div>
          <div className="tx-sub">
            <span>{time}</span>
            {sub && <span className="tx-sub-text">{sub}</span>}
          </div>
        </div>
        <div className={`tx-amt ${tx.type}`}>
          <Amount
            cents={tx.type === 'expense' ? -netExpense(tx) : tx.amount}
            currency={cur}
            masked={hideAmounts}
            sign={tx.type === 'income'}
          />
        </div>
      </div>
    </div>
  );
}
