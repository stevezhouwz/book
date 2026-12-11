import { useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight } from 'lucide-react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { Bars, Donut, TrendLine } from '../components/Charts';
import { Empty, Segmented } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { TxItem, useLookups } from '../components/TxItem';
import { Amount } from '../components/Amount';
import { CatIcon } from '../lib/icons';
import { netExpense } from '../lib/stats';
import { WEEK, cls, compact, fmt } from '../lib/utils';

type Period = 'week' | 'month' | 'year' | 'all';
type Kind = 'expense' | 'income';
type BarKind = 'expense' | 'income' | 'balance';
type AssetKind = 'net' | 'assets' | 'debts';

export function Stats() {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const currentLedgerId = useApp((s) => s.settings.currentLedgerId || 'default');
  const openEntry = useApp((s) => s.openEntry);
  const { cat } = useLookups();

  const [period, setPeriod] = useState<Period>('month');
  const [cursor, setCursor] = useState(dayjs());
  const [barKind, setBarKind] = useState<BarKind>('expense');
  const [assetKind, setAssetKind] = useState<AssetKind>('net');
  const [catKind, setCatKind] = useState<Kind>('expense');
  const [catLevel, setCatLevel] = useState<'top' | 'sub'>('top');
  const [selBar, setSelBar] = useState<number | null>(null);
  const [selAsset, setSelAsset] = useState<number | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const ledgerTxs = useMemo(
    () => data.transactions.filter((t) => (t.ledgerId || 'default') === currentLedgerId),
    [data.transactions, currentLedgerId],
  );

  // 计算当前周期起止日期（YYYY-MM-DD）及上个周期起止日期
  const range = useMemo(() => {
    if (period === 'week') {
      const start = cursor.startOf('week');
      const end = cursor.endOf('week');
      const prevS = start.subtract(1, 'week');
      const prevE = end.subtract(1, 'week');
      return {
        start: start.format('YYYY-MM-DD'),
        end: end.format('YYYY-MM-DD'),
        prevStart: prevS.format('YYYY-MM-DD'),
        prevEnd: prevE.format('YYYY-MM-DD'),
        title: `${start.format('YYYY年M月D日')} ~ ${end.format('M月D日')}`,
        isCurrent: cursor.isSame(dayjs(), 'week'),
      };
    }
    if (period === 'month') {
      const start = cursor.startOf('month');
      const end = cursor.endOf('month');
      const prevS = start.subtract(1, 'month');
      const prevE = prevS.endOf('month');
      return {
        start: start.format('YYYY-MM-DD'),
        end: end.format('YYYY-MM-DD'),
        prevStart: prevS.format('YYYY-MM-DD'),
        prevEnd: prevE.format('YYYY-MM-DD'),
        title: cursor.format('YYYY年M月'),
        isCurrent: cursor.isSame(dayjs(), 'month'),
      };
    }
    if (period === 'year') {
      const start = cursor.startOf('year');
      const end = cursor.endOf('year');
      const prevS = start.subtract(1, 'year');
      const prevE = prevS.endOf('year');
      return {
        start: start.format('YYYY-MM-DD'),
        end: end.format('YYYY-MM-DD'),
        prevStart: prevS.format('YYYY-MM-DD'),
        prevEnd: prevE.format('YYYY-MM-DD'),
        title: cursor.format('YYYY年'),
        isCurrent: cursor.isSame(dayjs(), 'year'),
      };
    }
    return {
      start: '0000-01-01',
      end: '9999-12-31',
      prevStart: '',
      prevEnd: '',
      title: '全部时间',
      isCurrent: true,
    };
  }, [period, cursor]);

  const periodTxs = useMemo(
    () =>
      ledgerTxs.filter((t) => {
        const d = t.date.slice(0, 10);
        return d >= range.start && d <= range.end;
      }),
    [ledgerTxs, range],
  );

  const prevTxs = useMemo(() => {
    if (!range.prevStart) return [];
    return ledgerTxs.filter((t) => {
      const d = t.date.slice(0, 10);
      return d >= range.prevStart && d <= range.prevEnd;
    });
  }, [ledgerTxs, range]);

  let expense = 0;
  let income = 0;
  for (const t of periodTxs) {
    if (t.type === 'expense') expense += netExpense(t);
    else if (t.type === 'income') income += t.amount;
  }
  const balance = income - expense;

  const divisor = useMemo(() => {
    if (period === 'week') return range.isCurrent ? dayjs().day() + 1 : 7;
    if (period === 'month') return range.isCurrent ? dayjs().date() : cursor.daysInMonth();
    if (period === 'year') return range.isCurrent ? dayjs().month() + 1 : 12;
    const days = new Set(periodTxs.map((t) => t.date.slice(0, 10))).size;
    return Math.max(days, 1);
  }, [period, range.isCurrent, cursor, periodTxs]);

  const avgExpense = Math.round(expense / Math.max(divisor, 1));

  // 柱状图与汇总表时间桶
  const buckets = useMemo(() => {
    const map = new Map<string, { label: string; full: string; expense: number; income: number; balance: number }>();
    const addKey = (k: string, label: string, full: string) => map.set(k, { label, full, expense: 0, income: 0, balance: 0 });

    if (period === 'week') {
      const s = dayjs(range.start);
      for (let i = 0; i < 7; i++) {
        const d = s.add(i, 'day');
        addKey(d.format('YYYY-MM-DD'), WEEK[d.day()], d.format('M月D日'));
      }
      for (const t of periodTxs) {
        const b = map.get(t.date.slice(0, 10));
        if (!b) continue;
        if (t.type === 'expense') b.expense += netExpense(t);
        else if (t.type === 'income') b.income += t.amount;
      }
    } else if (period === 'month') {
      const days = cursor.daysInMonth();
      for (let i = 1; i <= days; i++) {
        const k = `${cursor.format('YYYY-MM')}-${String(i).padStart(2, '0')}`;
        addKey(k, String(i), `${cursor.month() + 1}月${i}日`);
      }
      for (const t of periodTxs) {
        const b = map.get(t.date.slice(0, 10));
        if (!b) continue;
        if (t.type === 'expense') b.expense += netExpense(t);
        else if (t.type === 'income') b.income += t.amount;
      }
    } else if (period === 'year') {
      const y = cursor.format('YYYY');
      for (let i = 1; i <= 12; i++) {
        const k = `${y}-${String(i).padStart(2, '0')}`;
        addKey(k, `${i}月`, `${y}年${i}月`);
      }
      for (const t of periodTxs) {
        const b = map.get(t.date.slice(0, 7));
        if (!b) continue;
        if (t.type === 'expense') b.expense += netExpense(t);
        else if (t.type === 'income') b.income += t.amount;
      }
    } else {
      const years = [...new Set(periodTxs.map((t) => t.date.slice(0, 4)))].sort();
      (years.length ? years : [dayjs().format('YYYY')]).forEach((y) => addKey(y, `${y}`, `${y}年`));
      for (const t of periodTxs) {
        const b = map.get(t.date.slice(0, 4));
        if (!b) continue;
        if (t.type === 'expense') b.expense += netExpense(t);
        else if (t.type === 'income') b.income += t.amount;
      }
    }
    const arr = [...map.values()];
    arr.forEach((b) => (b.balance = b.income - b.expense));
    return arr;
  }, [period, range.start, cursor, periodTxs]);

  const barData = buckets.map((b) => ({
    label: b.label,
    value: barKind === 'expense' ? b.expense : barKind === 'income' ? b.income : b.balance,
  }));
  // 与上方「日均/月均支出」保持一致口径（按已过天数/月数求均）
  const barAvg = Math.round(
    (barKind === 'expense' ? expense : barKind === 'income' ? income : balance) / Math.max(divisor, 1),
  );
  const barColor =
    barKind === 'expense' ? 'var(--bar-expense)' : barKind === 'income' ? 'var(--bar-income)' : 'var(--income)';

  // 总资产历史趋势（基于全部账户初始余额 + 截止各时间桶的流水累计）
  const assetPoints = useMemo(() => {
    const baseBal = new Map<string, number>();
    data.accounts.forEach((a) => baseBal.set(a.id, a.initBalance));

    const keyOf = (date: string) =>
      period === 'week' || period === 'month' ? date.slice(0, 10) : period === 'year' ? date.slice(0, 7) : date.slice(0, 4);

    const bucketKeys =
      period === 'week'
        ? Array.from({ length: 7 }, (_, i) => dayjs(range.start).add(i, 'day').format('YYYY-MM-DD'))
        : period === 'month'
          ? Array.from({ length: cursor.daysInMonth() }, (_, i) => `${cursor.format('YYYY-MM')}-${String(i + 1).padStart(2, '0')}`)
          : period === 'year'
            ? Array.from({ length: 12 }, (_, i) => `${cursor.format('YYYY')}-${String(i + 1).padStart(2, '0')}`)
            : buckets.map((b) => b.label);

    const firstKey = bucketKeys[0] ?? '0000';
    const sorted = [...data.transactions].sort((a, b) => (a.date < b.date ? -1 : 1));
    let idx = 0;

    const applyTx = (t: (typeof sorted)[0]) => {
      if (t.type === 'expense') baseBal.set(t.accountId, (baseBal.get(t.accountId) ?? 0) - netExpense(t));
      else if (t.type === 'income') baseBal.set(t.accountId, (baseBal.get(t.accountId) ?? 0) + t.amount);
      else {
        baseBal.set(t.accountId, (baseBal.get(t.accountId) ?? 0) - t.amount);
        if (t.toAccountId) baseBal.set(t.toAccountId, (baseBal.get(t.toAccountId) ?? 0) + t.amount);
      }
    };

    while (idx < sorted.length && keyOf(sorted[idx].date) < firstKey) {
      applyTx(sorted[idx]);
      idx++;
    }

    return bucketKeys.map((bk, i) => {
      while (idx < sorted.length && keyOf(sorted[idx].date) <= bk) {
        applyTx(sorted[idx]);
        idx++;
      }
      let assets = 0;
      let debts = 0;
      baseBal.forEach((v) => {
        if (v >= 0) assets += v;
        else debts += -v;
      });
      return {
        label: buckets[i]?.label ?? bk,
        full: buckets[i]?.full ?? bk,
        value: assetKind === 'net' ? assets - debts : assetKind === 'assets' ? assets : debts,
      };
    });
  }, [data.accounts, data.transactions, period, range.start, cursor, buckets, assetKind]);

  // 分类占比（支持一级分类聚合 / 二级分类细化 + 环比）
  const catList = useMemo(() => periodTxs.filter((t) => t.type === catKind), [periodTxs, catKind]);
  const txVal = (t: (typeof catList)[0]) => (t.type === 'expense' ? netExpense(t) : t.amount);
  const catTotal = catList.reduce((s, t) => s + txVal(t), 0);

  const resolveKey = (cid: string | null) => {
    const k = cid ?? '';
    if (catLevel === 'sub') return k;
    return cat.get(k)?.parentId || k;
  };

  const prevByCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of prevTxs) {
      if (t.type !== catKind) continue;
      const k = resolveKey(t.categoryId);
      m.set(k, (m.get(k) || 0) + txVal(t));
    }
    return m;
  }, [prevTxs, catKind, catLevel, cat]); // eslint-disable-line react-hooks/exhaustive-deps

  const byCat = useMemo(() => {
    const m = new Map<string, { id: string; value: number; count: number }>();
    for (const t of catList) {
      const k = resolveKey(t.categoryId);
      const v = m.get(k) ?? { id: k, value: 0, count: 0 };
      v.value += txVal(t);
      v.count++;
      m.set(k, v);
    }
    return [...m.values()].sort((a, b) => b.value - a.value);
  }, [catList, catLevel, cat]); // eslint-disable-line react-hooks/exhaustive-deps

  const detailList = useMemo(
    () =>
      detail === null
        ? []
        : catList
            .filter((t) => resolveKey(t.categoryId) === detail)
            .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [detail, catList, catLevel, cat], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const shift = (n: number) => {
    if (period === 'all') return;
    setSelBar(null);
    setSelAsset(null);
    setCursor(cursor.add(n, period));
  };

  const nonEmptyRows = buckets.filter((b) => b.expense !== 0 || b.income !== 0);
  const labelEvery = period === 'month' ? 5 : 1;
  // 当月/本周/今年默认定位到「今天」而非未来月底日期
  const defaultIdx = useMemo(() => {
    if (!range.isCurrent) return Math.max(0, buckets.length - 1);
    if (period === 'month') return Math.min(dayjs().date() - 1, Math.max(0, buckets.length - 1));
    if (period === 'week') return Math.min(dayjs().day(), Math.max(0, buckets.length - 1));
    if (period === 'year') return Math.min(dayjs().month(), Math.max(0, buckets.length - 1));
    return Math.max(0, buckets.length - 1);
  }, [range.isCurrent, period, buckets.length]);
  const activeBarIdx = selBar ?? defaultIdx;
  const activeAssetIdx = selAsset ?? Math.min(defaultIdx, Math.max(0, assetPoints.length - 1));

  const catDisplayName = (id: string) => {
    const c = cat.get(id);
    if (!c) return '未分类';
    if (catLevel === 'sub' && c.parentId) {
      const p = cat.get(c.parentId);
      return p ? `${p.name}-${c.name}` : c.name;
    }
    return c.name;
  };

  return (
    <div className="screen-inner">
      <header className="screen-head">
        <h1>统计</h1>
      </header>

      <Segmented
        value={period}
        options={[
          { value: 'week', label: '周' },
          { value: 'month', label: '月' },
          { value: 'year', label: '年' },
          { value: 'all', label: '全部' },
        ]}
        onChange={(p) => {
          setPeriod(p);
          setSelBar(null);
          setSelAsset(null);
        }}
      />

      {period !== 'all' && (
        <div className="period-bar">
          <button className="icon-btn glass sm-orb" onClick={() => shift(-1)} aria-label="上一周期">
            <ChevronLeft size={18} />
          </button>
          <span className="num">{range.title}</span>
          <button className="icon-btn glass sm-orb" onClick={() => shift(1)} disabled={range.isCurrent} aria-label="下一周期">
            <ChevronRight size={18} />
          </button>
        </div>
      )}

      {/* 收支统计概览卡 */}
      <section className="card chart-card">
        <div className="card-title">
          <span>收支统计</span>
          <span className="muted small num">{periodTxs.length} 笔</span>
        </div>
        <div className="stat-grid">
          <div className="stat-cell">
            <span>支出</span>
            <Amount cents={expense} currency={cur} className="stat-cell-val" />
          </div>
          <div className="stat-cell">
            <span>收入</span>
            <Amount cents={income} currency={cur} className="stat-cell-val income" />
          </div>
          <div className="stat-cell">
            <span>结余</span>
            <Amount cents={balance} currency={cur} className={cls('stat-cell-val', balance < 0 && 'neg')} />
          </div>
          <div className="stat-cell">
            <span>{period === 'year' ? '月均支出' : '日均支出'}</span>
            <Amount cents={avgExpense} currency={cur} className="stat-cell-val" />
          </div>
        </div>
      </section>

      {/* 结余统计柱状图 */}
      <section className="card chart-card">
        <div className="card-title">
          <span>{barKind === 'expense' ? '支出' : barKind === 'income' ? '收入' : '结余'}统计图</span>
          <span className="muted small num">平均值 {cur}{fmt(barAvg)}</span>
        </div>
        {buckets[activeBarIdx] && (
          <div className="chart-pill-tip num">
            {buckets[activeBarIdx].full}：{cur}{fmt(barData[activeBarIdx]?.value ?? 0)}
          </div>
        )}
        <Bars data={barData} color={barColor} avg={barAvg} selected={activeBarIdx} onSelect={setSelBar} labelEvery={labelEvery} />
        <div className="chart-switch">
          <Segmented
            value={barKind}
            options={[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
              { value: 'balance', label: '结余' },
            ]}
            onChange={(v) => {
              setBarKind(v);
              setSelBar(null);
            }}
          />
        </div>
      </section>

      {/* 总资产趋势折线图 */}
      <section className="card chart-card">
        <div className="card-title">
          <span>总资产趋势图</span>
        </div>
        {assetPoints[activeAssetIdx] && (
          <div className="chart-pill-tip num">
            {assetPoints[activeAssetIdx].full}：{cur}{fmt(assetPoints[activeAssetIdx].value)}
          </div>
        )}
        <TrendLine
          points={assetPoints}
          color={assetKind === 'debts' ? 'var(--expense)' : 'var(--income)'}
          selected={activeAssetIdx}
          onSelect={setSelAsset}
          labelEvery={labelEvery}
        />
        <div className="chart-switch">
          <Segmented
            value={assetKind}
            options={[
              { value: 'net', label: '净资产' },
              { value: 'assets', label: '总资产' },
              { value: 'debts', label: '总负债' },
            ]}
            onChange={(v) => {
              setAssetKind(v);
              setSelAsset(null);
            }}
          />
        </div>
      </section>

      {/* 分类详情（一级 / 二级切换 + 环形图 + 环比） */}
      <section className="card chart-card">
        <div className="card-title">
          <span>
            {catKind === 'expense' ? '支出' : '收入'}分类详情
            {period !== 'all' && <em className="title-hint">（较上{period === 'week' ? '周' : period === 'month' ? '月' : '年'}）</em>}
          </span>
          <button
            className="level-toggle"
            onClick={() => setCatLevel(catLevel === 'top' ? 'sub' : 'top')}
          >
            {catLevel === 'top' ? '一级分类' : '二级分类'}
            <ArrowLeftRight size={12} />
          </button>
        </div>

        <div className="chart-switch" style={{ marginBottom: 14 }}>
          <Segmented
            value={catKind}
            options={[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ]}
            onChange={setCatKind}
            className={`seg-${catKind}`}
          />
        </div>

        {byCat.length === 0 ? (
          <Empty icon="stock" text={`暂无${catKind === 'expense' ? '支出' : '收入'}数据`} />
        ) : (
          <>
            <div className="donut-wrap">
              <Donut items={byCat.map((c) => ({ value: c.value, color: cat.get(c.id)?.color ?? '#94A3B8' }))} size={172} thickness={22}>
                <small>总{catKind === 'expense' ? '支出' : '收入'}</small>
                <b className="num">{cur}{Math.abs(catTotal) >= 1e7 ? compact(catTotal) : fmt(catTotal)}</b>
                <small>{byCat.length} 个分类</small>
              </Donut>
            </div>
            <div className="donut-legend">
              {byCat.slice(0, 6).map((c) => (
                <span key={c.id} className="legend-chip">
                  <i style={{ background: cat.get(c.id)?.color ?? '#94A3B8' }} />
                  {catDisplayName(c.id)} {catTotal ? ((c.value / catTotal) * 100).toFixed(1) : 0}%
                </span>
              ))}
            </div>
            <div className="rank">
              {byCat.map((c) => {
                const ct = cat.get(c.id);
                const pct = catTotal ? c.value / catTotal : 0;
                const prevVal = prevByCat.get(c.id) || 0;
                const delta = period === 'all' ? 0 : c.value - prevVal;
                return (
                  <button key={c.id} className="rank-item" onClick={() => setDetail(c.id)}>
                    <CatIcon icon={ct?.icon ?? 'more'} color={ct?.color ?? '#94A3B8'} size={38} />
                    <div className="rank-main">
                      <div className="rank-top">
                        <span>
                          {catDisplayName(c.id)} <em>{(pct * 100).toFixed(1)}%</em>
                        </span>
                        <div className="rank-right">
                          {delta !== 0 && (
                            <span className={cls('delta-tag num', delta > 0 ? 'up' : 'down')}>
                              {delta > 0 ? '▲' : '▼'} {cur}{compact(Math.abs(delta))}
                            </span>
                          )}
                          <b className="num">{cur}{fmt(c.value)}</b>
                        </div>
                      </div>
                      <div className="rank-sub-row">
                        <div className="rank-bar">
                          <i style={{ width: `${pct * 100}%`, background: ct?.color ?? '#94A3B8' }} />
                        </div>
                        <small className="muted num">{c.count} 笔</small>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* 周期账单汇总表 */}
      <section className="card chart-card">
        <div className="card-title">
          <span>账单汇总</span>
          <span className="muted small">{cur}</span>
        </div>
        <div className="sum-table">
          <div className="sum-row sum-head">
            <span>日期</span>
            <span>支出</span>
            <span>收入</span>
            <span>结余</span>
          </div>
          <div className="sum-row sum-bold">
            <span>总计</span>
            <span className="num">{Math.abs(expense) >= 1e7 ? (expense < 0 ? '-' : '') + compact(expense) : fmt(expense)}</span>
            <span className="num">{Math.abs(income) >= 1e7 ? (income < 0 ? '-' : '') + compact(income) : fmt(income)}</span>
            <span className={cls('num', balance >= 0 ? 'income' : 'neg')}>
              {Math.abs(balance) >= 1e7 ? (balance < 0 ? '-' : '') + compact(balance) : fmt(balance)}
            </span>
          </div>
          {nonEmptyRows.map((b, i) => {
            const cell = (v: number) => (Math.abs(v) >= 1e7 ? (v < 0 ? '-' : '') + compact(v) : fmt(v));
            return (
              <div key={i} className="sum-row">
                <span>{b.label}</span>
                <span className="num">{cell(b.expense)}</span>
                <span className="num">{cell(b.income)}</span>
                <span className={cls('num', b.balance >= 0 ? 'income' : 'neg')}>{cell(b.balance)}</span>
              </div>
            );
          })}
        </div>
      </section>

      <Sheet
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={`${catDisplayName(detail ?? '')} · ${detailList.length} 笔`}
      >
        <div className="sheet-list">
          {detailList.map((t) => (
            <TxItem
              key={t.id}
              tx={t}
              onClick={() => {
                setDetail(null);
                setTimeout(() => openEntry({ tx: t }), 340);
              }}
            />
          ))}
        </div>
      </Sheet>
    </div>
  );
}
