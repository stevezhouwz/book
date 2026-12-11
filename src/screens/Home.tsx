import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Search, Target, TrendingUp, X } from 'lucide-react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { budgetStatus, groupByDay, netExpense, totals } from '../lib/stats';
import { cls, compact, dayLabel, fmt, thisMonth, uid } from '../lib/utils';
import { buildDemoData } from '../lib/demo';
import { TxItem, useLookups } from '../components/TxItem';
import { Empty, Segmented } from '../components/ui';
import { Amount } from '../components/Amount';
import { Donut, SplineArea } from '../components/Charts';
import { MonthPickerSheet } from '../components/DatePickers';
import { CalendarSheet } from '../components/CalendarSheet';
import { LedgerBadge, LedgerSheet } from '../components/LedgerSheet';
import type { TxType } from '../lib/types';

const FILTERS: { value: 'all' | TxType; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '转账' },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了，注意休息';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export function Home() {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const hideAmounts = useApp((s) => !!s.settings.hideAmounts);
  const currentLedgerId = useApp((s) => s.settings.currentLedgerId || 'default');
  const openEntry = useApp((s) => s.openEntry);
  const updateSettings = useApp((s) => s.updateSettings);
  const appendData = useApp((s) => s.appendData);
  const toast = useApp((s) => s.toast);
  const push = useApp((s) => s.push);
  const setTab = useApp((s) => s.setTab);
  const { cat, acc } = useLookups();

  const [month, setMonth] = useState(thisMonth());
  const [monthOpen, setMonthOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | TxType>('all');
  const [accFilter, setAccFilter] = useState<string>('all');
  const [reimburseOnly, setReimburseOnly] = useState(false);
  const [limit, setLimit] = useState(40);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const activeAccounts = useMemo(() => data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort), [data.accounts]);

  useEffect(() => {
    if (searching) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 140);
      return () => clearTimeout(t);
    }
  }, [searching]);

  const ledgerTxs = useMemo(
    () => data.transactions.filter((t) => (t.ledgerId || 'default') === currentLedgerId),
    [data.transactions, currentLedgerId],
  );
  const activeMonths = useMemo(() => new Set(ledgerTxs.map((t) => t.date.slice(0, 7))), [ledgerTxs]);
  const monthTxs = useMemo(() => ledgerTxs.filter((t) => t.date.startsWith(month)), [ledgerTxs, month]);
  const pendingReimburseSum = useMemo(
    () => ledgerTxs.filter((t) => t.type === 'expense' && t.reimbursable && !t.reimbursed).reduce((s, t) => s + netExpense(t), 0),
    [ledgerTxs],
  );
  const mt = useMemo(() => totals(monthTxs), [monthTxs]);
  const budget = useMemo(() => budgetStatus(data, month, currentLedgerId).total, [data, month, currentLedgerId]);

  /** 本月累计支出曲线（用于主卡丝滑曲线面积图） */
  const cumExpenseCurve = useMemo(() => {
    const isCur = month === thisMonth();
    const days = isCur ? Math.max(dayjs().date(), 7) : dayjs(month + '-01').daysInMonth();
    const daily = new Array<number>(days).fill(0);
    for (const t of monthTxs) {
      if (t.type !== 'expense') continue;
      const d = parseInt(t.date.slice(8, 10)) - 1;
      if (d >= 0 && d < days) daily[d] += netExpense(t);
    }
    let accSum = 0;
    return daily.map((v) => (accSum += v));
  }, [monthTxs, month]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    let l = q
      ? ledgerTxs.filter((t) => {
          const hay = [
            t.note,
            cat.get(t.categoryId ?? '')?.name,
            acc.get(t.accountId)?.name,
            acc.get(t.toAccountId ?? '')?.name,
            (t.amount / 100).toFixed(2),
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : monthTxs;
    if (filter !== 'all') l = l.filter((t) => t.type === filter);
    if (accFilter !== 'all') l = l.filter((t) => t.accountId === accFilter || t.toAccountId === accFilter);
    if (reimburseOnly) l = ledgerTxs.filter((t) => t.type === 'expense' && t.reimbursable && !t.reimbursed);
    return l;
  }, [ledgerTxs, monthTxs, query, filter, accFilter, reimburseOnly, cat, acc]);
  const groups = useMemo(() => groupByDay(list), [list]);

  const shift = (n: number) => setMonth(dayjs(month + '-01').add(n, 'month').format('YYYY-MM'));
  const loadDemo = async () => {
    const demo = buildDemoData(data, currentLedgerId);
    await appendData({
      transactions: demo.transactions,
      budgets: demo.addBudget ? [{ id: uid(), categoryId: null, amount: 500000 }] : [],
    });
    updateSettings({ templates: demo.templates });
    toast(`已填充 ${demo.transactions.length} 笔示例账单与 3 个快捷模板`, 'success');
  };
  const isCurMonth = month === thisMonth();
  const saveRate = mt.income > 0 ? Math.max(0, Math.round((mt.balance / mt.income) * 100)) : null;
  const budgetRatio = budget && budget.amount > 0 ? budget.spent / budget.amount : 0;

  return (
    <div className="screen-inner">
      <header className="home-head">
        <div>
          <div className="hello">{greeting()}</div>
          <div className="brand-row">
            <h1 className="brand">流光记账</h1>
            <LedgerBadge onClick={() => setLedgerOpen(true)} />
          </div>
        </div>
        <div className="home-head-acts">
          <button
            className="icon-btn glass"
            onClick={() => setCalOpen(true)}
            aria-label="收支日历"
          >
            <CalendarDays size={19} />
          </button>
          <button
            className={cls('icon-btn glass search-orb', searching && 'active')}
            onClick={() => {
              setSearching(!searching);
              setQuery('');
            }}
            aria-label={searching ? '关闭搜索' : '搜索账单'}
            aria-expanded={searching}
          >
            <span className="orb-ico" key={searching ? 'x' : 's'}>
              {searching ? <X size={19} /> : <Search size={19} />}
            </span>
          </button>
        </div>
      </header>

      <div className={cls('collapse', searching && 'open')}>
        <div className="collapse-inner">
          <div className="search-bar card">
            <Search size={17} className="muted" />
            <input
              ref={searchInputRef}
              placeholder="搜索备注、分类、账户或金额"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button className="search-clear" onClick={() => setQuery('')} aria-label="清除">
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className={cls('collapse', !query && 'open')}>
        <div className="collapse-inner home-overview">
          {/* 深海青玉液态玻璃主卡 */}
          <section className="hero hero-home">
            <div className="hero-top">
              <div className="month-switch">
                <button onClick={() => shift(-1)} aria-label="上个月">
                  <ChevronLeft size={16} />
                </button>
                <button className="month-label" onClick={() => setMonthOpen(true)}>
                  {dayjs(month + '-01').format('YYYY年M月')}
                  <ChevronDown size={13} />
                </button>
                <button onClick={() => shift(1)} aria-label="下个月">
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="hero-top-right">
                {!isCurMonth ? (
                  <button className="hero-today" onClick={() => setMonth(thisMonth())}>
                    回本月
                  </button>
                ) : (
                  <span className="hero-badge">{monthTxs.length} 笔账单</span>
                )}
                <button
                  className="hero-eye"
                  aria-label={hideAmounts ? '显示金额' : '隐藏金额'}
                  aria-pressed={hideAmounts}
                  onClick={() => updateSettings({ hideAmounts: !hideAmounts })}
                >
                  {hideAmounts ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="hero-label">本月总支出</div>
            <div className="hero-amount hero-amount-lg">
              <Amount cents={mt.expense} currency={cur} masked={hideAmounts} animate />
            </div>

            <div className="hero-curve">
              <SplineArea key={month} values={cumExpenseCurve} color="#E0F2FE" height={58} />
            </div>

            <div className="hero-pills">
              <div className="hero-pill">
                <span>本月收入</span>
                <Amount cents={mt.income} currency={cur} masked={hideAmounts} animate className="hero-pill-val" />
              </div>
              <div className="hero-pill">
                <span>本月结余</span>
                <Amount cents={mt.balance} currency={cur} masked={hideAmounts} animate className="hero-pill-val" />
              </div>
            </div>
          </section>

          {/* 2 列柔和色相 Bento 洞察卡片 */}
          <div className="bento-row">
            <button className="bento bento-blue card" onClick={() => push('budget')}>
              <div className="bento-head">
                <span className="bento-tag">
                  <Target size={13} /> 月预算
                </span>
              </div>
              {budget && budget.amount > 0 ? (
                <div className="bento-budget">
                  <Donut
                    size={54}
                    thickness={6}
                    items={[
                      { value: Math.min(budget.spent, budget.amount), color: budgetRatio > 1 ? 'var(--expense)' : 'var(--accent)' },
                      { value: Math.max(budget.amount - budget.spent, 0), color: 'transparent' },
                    ]}
                  >
                    <small className="num">
                      {budget.spent < budget.amount ? Math.min(99, Math.round(budgetRatio * 100)) : Math.round(budgetRatio * 100)}%
                    </small>
                  </Donut>
                  <div className="bento-budget-text">
                    <small>{budget.spent > budget.amount ? '已超支' : '剩余可用'}</small>
                    {Math.abs(budget.amount - budget.spent) >= 1e10 ? (
                      <span className={cls('bento-val num', budgetRatio > 1 && 'neg')}>
                        {hideAmounts ? `${cur}****` : `${cur}${compact(Math.abs(budget.amount - budget.spent))}`}
                      </span>
                    ) : (
                      <Amount
                        cents={Math.abs(budget.amount - budget.spent)}
                        currency={cur}
                        masked={hideAmounts}
                        className={cls('bento-val', budgetRatio > 1 && 'neg')}
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div className="bento-cta">
                  <b>未设置</b>
                  <span>轻点规划本月预算 →</span>
                </div>
              )}
            </button>

            <button className="bento bento-green card" onClick={() => setTab('stats')}>
              <div className="bento-head">
                <span className="bento-tag income">
                  <TrendingUp size={13} /> 储蓄率
                </span>
              </div>
              <div className="bento-rate">
                <b className="num">{saveRate !== null ? `${saveRate}%` : '—'}</b>
                <span>
                  {mt.income > 0
                    ? hideAmounts
                      ? `净存 ${cur}****`
                      : `净存 ${cur}${fmt(Math.max(0, mt.balance), { decimals: false })}`
                    : '查看收支趋势 →'}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>

      <div className="filter-row">
        <Segmented value={filter} options={FILTERS} onChange={setFilter} className="seg-filter" />
        {(activeAccounts.length > 1 || pendingReimburseSum > 0) && (
          <div className="acc-filter-bar" role="listbox" aria-label="按账户筛选">
            {pendingReimburseSum > 0 && (
              <button
                className={cls('qtag reimburse-qtag', reimburseOnly && 'active')}
                onClick={() => setReimburseOnly(!reimburseOnly)}
              >
                待报销 {hideAmounts ? `${cur}****` : `${cur}${fmt(pendingReimburseSum, { decimals: false })}`}
              </button>
            )}
            {activeAccounts.length > 1 && (
              <>
                <button
                  className={cls('qtag', !reimburseOnly && accFilter === 'all' && 'active')}
                  onClick={() => {
                    setReimburseOnly(false);
                    setAccFilter('all');
                  }}
                >
                  全部账户
                </button>
                {activeAccounts.map((a) => (
                  <button
                    key={a.id}
                    className={cls('qtag acc-qtag', !reimburseOnly && accFilter === a.id && 'active')}
                    onClick={() => {
                      setReimburseOnly(false);
                      setAccFilter(accFilter === a.id ? 'all' : a.id);
                    }}
                  >
                    <i style={{ background: a.color }} />
                    {a.name}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        {query && <span className="muted small">找到 {list.length} 条</span>}
      </div>

      {groups.length === 0 ? (
        <Empty
          text={query ? '没有找到相关记录' : '这个月还没有记账'}
          action={
            !query && (
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={() => openEntry()}>
                  记一笔
                </button>
                <button className="btn btn-ghost" onClick={loadDemo}>
                  填充演示数据
                </button>
              </div>
            )
          }
        />
      ) : (
        <>
          {groups.slice(0, limit).map((g) => (
            <section key={g.date} className="day card">
              <div className="day-head">
                <span>{dayLabel(g.date)}</span>
                <span className="day-sum num">
                  {g.expense > 0 && <>支 {hideAmounts ? '****' : fmt(g.expense)}</>}
                  {g.income > 0 && <>　收 {hideAmounts ? '****' : fmt(g.income)}</>}
                </span>
              </div>
              {g.items.map((t) => (
                <TxItem key={t.id} tx={t} onClick={() => openEntry({ tx: t })} />
              ))}
            </section>
          ))}
          {groups.length > limit && (
            <button className="btn btn-ghost block" onClick={() => setLimit(limit + 40)}>
              加载更多
            </button>
          )}
        </>
      )}

      <MonthPickerSheet
        open={monthOpen}
        value={month}
        activeMonths={activeMonths}
        onChange={setMonth}
        onClose={() => setMonthOpen(false)}
      />

      <CalendarSheet
        open={calOpen}
        month={month}
        onMonthChange={setMonth}
        transactions={ledgerTxs}
        onClose={() => setCalOpen(false)}
      />

      <LedgerSheet open={ledgerOpen} onClose={() => setLedgerOpen(false)} />
    </div>
  );
}
