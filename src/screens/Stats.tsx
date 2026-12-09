import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { Bars, Donut } from '../components/Charts';
import { Empty, Segmented } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { TxItem, useLookups } from '../components/TxItem';
import { CatIcon } from '../lib/icons';
import { Amount } from '../components/Amount';
import { cls, compact, fmt } from '../lib/utils';

type Mode = 'month' | 'year';
type Kind = 'expense' | 'income';

export function Stats() {
  const txs = useApp((s) => s.data.transactions);
  const cur = useApp((s) => s.settings.currency);
  const openEntry = useApp((s) => s.openEntry);
  const { cat } = useLookups();

  const [mode, setMode] = useState<Mode>('month');
  const [kind, setKind] = useState<Kind>('expense');
  const [cursor, setCursor] = useState(dayjs());
  const [sel, setSel] = useState<number | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const prefix = mode === 'month' ? cursor.format('YYYY-MM') : cursor.format('YYYY');
  const prevPrefix = mode === 'month' ? cursor.subtract(1, 'month').format('YYYY-MM') : cursor.subtract(1, 'year').format('YYYY');

  const periodTxs = useMemo(() => txs.filter((t) => t.date.startsWith(prefix)), [txs, prefix]);
  const periodIncome = useMemo(() => periodTxs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0), [periodTxs]);
  const periodExpense = useMemo(() => periodTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0), [periodTxs]);
  const net = periodIncome - periodExpense;
  const saveRate = periodIncome > 0 ? Math.round((net / periodIncome) * 100) : null;

  const list = useMemo(() => periodTxs.filter((t) => t.type === kind), [periodTxs, kind]);
  const total = list.reduce((s, t) => s + t.amount, 0);
  const prevTotal = useMemo(
    () => txs.filter((t) => t.type === kind && t.date.startsWith(prevPrefix)).reduce((s, t) => s + t.amount, 0),
    [txs, kind, prevPrefix],
  );

  const trend = useMemo(() => {
    if (mode === 'month') {
      const days = cursor.daysInMonth();
      const arr = Array.from({ length: days }, (_, i) => ({ label: String(i + 1), value: 0 }));
      list.forEach((t) => (arr[parseInt(t.date.slice(8, 10)) - 1].value += t.amount));
      return arr;
    }
    const arr = Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1}月`, value: 0 }));
    list.forEach((t) => (arr[parseInt(t.date.slice(5, 7)) - 1].value += t.amount));
    return arr;
  }, [list, mode, cursor]);

  const byCat = useMemo(() => {
    const m = new Map<string, { id: string; value: number; count: number }>();
    list.forEach((t) => {
      const k = t.categoryId ?? '';
      const v = m.get(k) ?? { id: k, value: 0, count: 0 };
      v.value += t.amount;
      v.count++;
      m.set(k, v);
    });
    return [...m.values()].sort((a, b) => b.value - a.value);
  }, [list]);

  const isCurrent = mode === 'month' ? cursor.isSame(dayjs(), 'month') : cursor.isSame(dayjs(), 'year');
  const divisor =
    mode === 'month'
      ? isCurrent ? dayjs().date() : cursor.daysInMonth()
      : isCurrent ? dayjs().month() + 1 : 12;
  const avg = divisor ? Math.round(total / divisor) : 0;
  const diff = prevTotal ? (total - prevTotal) / prevTotal : null;
  const color = kind === 'expense' ? 'var(--bar-expense)' : 'var(--bar-income)';
  const label = kind === 'expense' ? '支出' : '收入';

  const shift = (n: number) => {
    setSel(null);
    setCursor(cursor.add(n, mode));
  };

  const detailList = useMemo(
    () => (detail === null ? [] : list.filter((t) => (t.categoryId ?? '') === detail).sort((a, b) => (a.date < b.date ? 1 : -1))),
    [detail, list],
  );

  return (
    <div className="screen-inner">
      <header className="screen-head">
        <h1>统计</h1>
        <Segmented
          value={mode}
          options={[
            { value: 'month', label: '月' },
            { value: 'year', label: '年' },
          ]}
          onChange={(m) => {
            setMode(m);
            setSel(null);
          }}
          className="seg-sm"
        />
      </header>

      <div className="period-bar">
        <button className="icon-btn" onClick={() => shift(-1)} aria-label={mode === 'month' ? '上个月' : '上一年'}>
          <ChevronLeft size={20} />
        </button>
        <span>{mode === 'month' ? cursor.format('YYYY年M月') : cursor.format('YYYY年')}</span>
        <button className="icon-btn" onClick={() => shift(1)} disabled={isCurrent} aria-label={mode === 'month' ? '下个月' : '下一年'}>
          <ChevronRight size={20} />
        </button>
      </div>

      <Segmented
        value={kind}
        options={[
          { value: 'expense', label: '支出' },
          { value: 'income', label: '收入' },
        ]}
        onChange={(k) => {
          setKind(k);
          setSel(null);
        }}
        className={`seg-${kind}`}
      />

      <section className="card stat-card">
        <div className="stat-head-row">
          <div className="stat-head-main">
            <div className="stat-label">总{label}</div>
            <div className="stat-total">
              <Amount cents={total} currency={cur} animate />
            </div>
          </div>
          {saveRate !== null && (
            <div className="save-badge">
              <span>储蓄率</span>
              <b className={cls('num', saveRate < 0 && 'neg')}>
                {saveRate < -999 ? '<-999%' : `${saveRate}%`}
              </b>
            </div>
          )}
        </div>
        <div className="stat-meta">
          <span>
            {mode === 'month' ? '日均' : '月均'} <b className="num"><Amount cents={avg} currency={cur} /></b>
          </span>
          <span>
            共 <b className="num">{list.length}</b> 笔
          </span>
          <span>
            结余 <b className={cls('num', net < 0 && 'neg')}><Amount cents={net} currency={cur} /></b>
          </span>
          {diff !== null && (
            <span className={diff > 0 ? (kind === 'expense' ? 'up-bad' : 'up-good') : kind === 'expense' ? 'up-good' : 'up-bad'}>
              环比 {diff > 0 ? '↑' : '↓'}
              {Math.abs(diff * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </section>

      <section className="card chart-card">
        <div className="card-title">
          <span>{label}趋势</span>
          <span className="muted small num">
            {sel !== null
              ? `${mode === 'month' ? `${cursor.month() + 1}月${trend[sel].label}日` : trend[sel].label}：${cur}${fmt(trend[sel].value)}`
              : `最高 ${cur}${compact(Math.max(0, ...trend.map((t) => t.value)) * 1)}`}
          </span>
        </div>
        <Bars data={trend} color={color} selected={sel} onSelect={setSel} labelEvery={mode === 'month' ? 5 : 1} />
      </section>

      <section className="card chart-card">
        <div className="card-title">
          <span>分类占比</span>
        </div>
        {byCat.length === 0 ? (
          <Empty icon="stock" text={`暂无${label}数据`} />
        ) : (
          <>
            <div className="donut-wrap">
              <Donut items={byCat.map((c) => ({ value: c.value, color: cat.get(c.id)?.color ?? '#94A3B8' }))}>
                <small>{label}</small>
                <b className="num">{compact(total)}</b>
                <small>{byCat.length} 个分类</small>
              </Donut>
            </div>
            <div className="rank">
              {byCat.map((c) => {
                const ct = cat.get(c.id);
                const pct = total ? c.value / total : 0;
                return (
                  <button key={c.id} className="rank-item" onClick={() => setDetail(c.id)}>
                    <CatIcon icon={ct?.icon ?? 'more'} color={ct?.color ?? '#94A3B8'} size={36} />
                    <div className="rank-main">
                      <div className="rank-top">
                        <span>
                          {ct?.name ?? '未分类'} <em>{(pct * 100).toFixed(1)}%</em>
                        </span>
                        <b className="num">{cur}{fmt(c.value)}</b>
                      </div>
                      <div className="rank-bar">
                        <i style={{ width: `${pct * 100}%`, background: ct?.color ?? '#94A3B8' }} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      <Sheet
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={`${cat.get(detail ?? '')?.name ?? '未分类'} · ${detailList.length} 笔`}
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
