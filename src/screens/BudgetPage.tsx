import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { budgetStatus } from '../lib/stats';
import { PageShell, Empty, Progress } from '../components/ui';
import { Donut } from '../components/Charts';
import { Sheet } from '../components/Sheet';
import { Amount } from '../components/Amount';
import { CatIcon } from '../lib/icons';
import type { Budget } from '../lib/types';
import { centsToInput, clampMoneyInput, cls, compact, fmt, thisMonth, uid } from '../lib/utils';

export function BudgetPage() {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const currentLedgerId = useApp((s) => s.settings.currentLedgerId || 'default');
  const [editor, setEditor] = useState<Budget | 'new' | 'total' | null>(null);
  const ym = thisMonth();
  const st = useMemo(() => budgetStatus(data, ym, currentLedgerId), [data, ym, currentLedgerId]);
  const catMap = new Map(data.categories.map((c) => [c.id, c]));

  const daysLeft = dayjs().daysInMonth() - dayjs().date() + 1;
  const total = st.total;
  const remain = total ? total.amount - total.spent : 0;
  const ratio = total && total.amount ? total.spent / total.amount : 0;

  return (
    <PageShell
      title="预算管理"
      right={
        <button className="icon-btn" onClick={() => setEditor('new')} aria-label="添加预算">
          <Plus size={22} />
        </button>
      }
    >
      <section className="card budget-hero">
        {total ? (
          <>
            <Donut items={[{ value: Math.min(total.spent, total.amount), color: ratio > 1 ? 'var(--expense)' : 'var(--accent)' }, { value: Math.max(remain, 0), color: 'transparent' }]} size={140} thickness={13}>
              <small>{remain >= 0 ? '剩余' : '超支'}</small>
              <b className="num">{compact(Math.abs(remain))}</b>
              <small>
                {total.spent < total.amount ? Math.min(99, Math.round(ratio * 100)) : Math.min(999, Math.round(ratio * 100))}%
              </small>
            </Donut>
            <div className="budget-hero-info">
              <div>
                <span>{dayjs().format('M月')}总预算</span>
                <b className="num"><Amount cents={total.amount} currency={cur} /></b>
              </div>
              <div>
                <span>已支出</span>
                <b className="num"><Amount cents={total.spent} currency={cur} /></b>
              </div>
              <div>
                <span>日均可用（剩 {daysLeft} 天）</span>
                <b className="num"><Amount cents={Math.max(0, Math.floor(remain / daysLeft))} currency={cur} /></b>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditor(total)}>
                修改总预算
              </button>
            </div>
          </>
        ) : (
          <div className="budget-empty">
            <p>设置一个月度总预算，花钱更有数</p>
            <p className="muted small">本月已支出 {cur}{fmt(st.spentTotal)}</p>
            <button className="btn btn-primary" onClick={() => setEditor('total')}>
              设置总预算
            </button>
          </div>
        )}
      </section>

      <div className="group-title">
        <span>分类预算</span>
        <button className="link" onClick={() => setEditor('new')}>
          + 添加
        </button>
      </div>
      {st.cats.length === 0 ? (
        <Empty icon="target" text="为常用分类设置预算，超支会自动提醒" />
      ) : (
        <div className="card">
          {st.cats.map((b) => {
            const c = catMap.get(b.categoryId!);
            const r = b.amount ? b.spent / b.amount : 0;
            return (
              <div key={b.id} className="budget-row" onClick={() => setEditor(b)}>
                <CatIcon icon={c?.icon ?? 'more'} color={c?.color ?? '#94A3B8'} size={38} />
                <div className="budget-main">
                  <div className="budget-top">
                    <span>{c?.name ?? '已删除分类'}</span>
                    <span className={cls('num small', r > 1 && 'neg')}>
                      {r > 1 ? '超支 ' : '剩余 '}
                      {cur}
                      {fmt(Math.abs(b.amount - b.spent))}
                    </span>
                  </div>
                  <Progress value={r} color={c?.color} />
                  <div className="budget-sub muted small num">
                    已用 {cur}{fmt(b.spent)} / {cur}{fmt(b.amount)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BudgetEditor value={editor} onClose={() => setEditor(null)} />
    </PageShell>
  );
}

function BudgetEditor({ value, onClose }: { value: Budget | 'new' | 'total' | null; onClose: () => void }) {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const { saveBudget, deleteBudget, toast } = useApp.getState();
  const editing = value && typeof value === 'object' ? value : null;
  const [catId, setCatId] = useState<string | null>(null);
  const [amt, setAmt] = useState('');

  useEffect(() => {
    if (!value) return;
    if (editing) {
      setCatId(editing.categoryId);
      setAmt(centsToInput(editing.amount));
    } else {
      setCatId(value === 'total' ? null : data.categories.find((c) => c.type === 'expense' && !data.budgets.some((b) => b.categoryId === c.id))?.id ?? null);
      setAmt('');
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const cats = data.categories.filter((c) => c.type === 'expense').sort((a, b) => a.sort - b.sort);

  const save = () => {
    const amount = Math.round((parseFloat(amt) || 0) * 100);
    if (amount <= 0) return toast('请输入预算金额', 'warn');
    const existing = data.budgets.find((b) => b.categoryId === catId && b.id !== editing?.id);
    saveBudget({ id: existing?.id ?? editing?.id ?? uid(), categoryId: catId, amount });
    if (existing && editing) deleteBudget(editing.id);
    toast('预算已保存', 'success');
    onClose();
  };

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={editing ? '编辑预算' : '添加预算'}
      right={
        <button className="btn btn-primary btn-sm" onClick={save}>
          保存
        </button>
      }
    >
      <div className="form">
        <label className="field big-input">
          <span>每月预算金额</span>
          <div className="big-input-row">
            <em>{cur}</em>
            <input value={amt} inputMode="decimal" placeholder="0" onChange={(e) => setAmt(clampMoneyInput(e.target.value))} />
          </div>
        </label>
        <div className="field">
          <span>预算范围</span>
          <div className="chips">
            <button className={cls('pill', catId === null && 'active')} onClick={() => setCatId(null)}>
              月度总预算
            </button>
            {cats.map((c) => (
              <button key={c.id} className={cls('pill', catId === c.id && 'active')} onClick={() => setCatId(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        </div>
        {editing && (
          <button
            className="btn btn-danger-soft block"
            onClick={() => {
              deleteBudget(editing.id);
              toast('已删除预算');
              onClose();
            }}
          >
            删除预算
          </button>
        )}
      </div>
    </Sheet>
  );
}
