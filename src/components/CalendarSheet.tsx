import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import dayjs from 'dayjs';
import { Sheet } from './Sheet';
import { TxItem } from './TxItem';
import { useApp } from '../lib/store';
import { netExpense } from '../lib/stats';
import { cls, compact, dayLabel, fmt, today } from '../lib/utils';
import type { Transaction } from '../lib/types';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function CalendarSheet({
  open,
  month,
  onMonthChange,
  transactions,
  onClose,
}: {
  open: boolean;
  month: string;
  onMonthChange: (m: string) => void;
  transactions: Transaction[];
  onClose: () => void;
}) {
  const hideAmounts = useApp((s) => !!s.settings.hideAmounts);
  const openEntry = useApp((s) => s.openEntry);
  const curDay = today();
  const [selectedDay, setSelectedDay] = useState<string>(() =>
    curDay.startsWith(month) ? curDay : `${month}-01`,
  );

  useEffect(() => {
    if (!selectedDay.startsWith(month)) {
      setSelectedDay(curDay.startsWith(month) ? curDay : `${month}-01`);
    }
  }, [month, curDay, selectedDay]);

  const monthStart = dayjs(`${month}-01`);
  const daysInMonth = monthStart.daysInMonth();
  const firstDow = monthStart.day();

  const dailyMap = useMemo(() => {
    const m = new Map<string, { exp: number; inc: number; list: Transaction[] }>();
    for (const t of transactions) {
      if (!t.date.startsWith(month)) continue;
      const d = t.date.slice(0, 10);
      let entry = m.get(d);
      if (!entry) {
        entry = { exp: 0, inc: 0, list: [] };
        m.set(d, entry);
      }
      entry.list.push(t);
      if (t.type === 'expense') entry.exp += netExpense(t);
      else if (t.type === 'income') entry.inc += t.amount;
    }
    return m;
  }, [transactions, month]);

  const cells = useMemo(() => {
    const arr: (string | null)[] = [];
    for (let i = 0; i < firstDow; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      arr.push(`${month}-${String(d).padStart(2, '0')}`);
    }
    return arr;
  }, [firstDow, daysInMonth, month]);

  const selectedInfo = dailyMap.get(selectedDay);
  const shiftMonth = (n: number) => onMonthChange(monthStart.add(n, 'month').format('YYYY-MM'));

  const shortMoney = (cents: number) => {
    if (hideAmounts) return '**';
    if (cents >= 1_000_000) return compact(cents);
    return fmt(cents, { decimals: cents % 100 !== 0 && cents < 100_000 });
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="收支日历"
      right={
        <div className="cal-nav">
          <button className="cal-nav-btn" onClick={() => shiftMonth(-1)} aria-label="上个月">
            <ChevronLeft size={16} />
          </button>
          <span className="cal-nav-label num">{monthStart.format('YYYY年M月')}</span>
          <button className="cal-nav-btn" onClick={() => shiftMonth(1)} aria-label="下个月">
            <ChevronRight size={16} />
          </button>
        </div>
      }
    >
      <div className="cal-wrap">
        <div className="cal-week">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="cal-grid">
          {cells.map((d, i) => {
            if (!d) return <span key={`e-${i}`} className="cal-cell empty" />;
            const info = dailyMap.get(d);
            const isToday = d === curDay;
            const isSel = d === selectedDay;
            return (
              <button
                key={d}
                type="button"
                className={cls('cal-cell', isToday && 'today', isSel && 'selected', !!info && 'has-tx')}
                onClick={() => setSelectedDay(d)}
              >
                <span className="cal-day num">{parseInt(d.slice(8, 10), 10)}</span>
                {info && info.exp > 0 && <span className="cal-exp num">-{shortMoney(info.exp)}</span>}
                {info && info.inc > 0 && <span className="cal-inc num">+{shortMoney(info.inc)}</span>}
              </button>
            );
          })}
        </div>

        <div className="cal-detail card">
          <div className="cal-detail-head">
            <div>
              <b>{dayLabel(selectedDay)}</b>
              <span className="cal-detail-sum num">
                {selectedInfo
                  ? hideAmounts
                    ? '支 ****'
                    : `${selectedInfo.exp > 0 ? `支 ${fmt(selectedInfo.exp)}` : ''}${selectedInfo.exp > 0 && selectedInfo.inc > 0 ? ' · ' : ''}${selectedInfo.inc > 0 ? `收 ${fmt(selectedInfo.inc)}` : ''}` || '无收支'
                  : '当日暂无账单'}
              </span>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                onClose();
                openEntry({ preset: { date: `${selectedDay} ${dayjs().format('HH:mm')}` } });
              }}
            >
              <Plus size={14} /> 补记
            </button>
          </div>
          {selectedInfo?.list.length ? (
            <div className="cal-detail-list">
              {selectedInfo.list.map((t) => (
                <TxItem
                  key={t.id}
                  tx={t}
                  onClick={() => {
                    onClose();
                    openEntry({ tx: t });
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}
