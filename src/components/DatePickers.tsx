import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import dayjs from 'dayjs';
import { Sheet } from './Sheet';
import { cls, haptic } from '../lib/utils';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

/** 自定义月份选择弹窗（替代原生 input[type="month"]） */
export function MonthPickerSheet({
  open,
  value,
  activeMonths,
  onChange,
  onClose,
}: {
  open: boolean;
  value: string; // YYYY-MM
  activeMonths?: Set<string>;
  onChange: (ym: string) => void;
  onClose: () => void;
}) {
  const [year, setYear] = useState(() => parseInt(value.slice(0, 4)) || dayjs().year());
  useEffect(() => {
    if (open) setYear(parseInt(value.slice(0, 4)) || dayjs().year());
  }, [open, value]);

  const nowYm = dayjs().format('YYYY-MM');

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="选择月份"
      right={
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => {
            haptic();
            onChange(nowYm);
            onClose();
          }}
        >
          回到本月
        </button>
      }
    >
      <div className="dp">
        <div className="dp-nav">
          <button className="icon-btn sm" onClick={() => setYear((y) => y - 1)} aria-label="上一年">
            <ChevronLeft size={18} />
          </button>
          <span className="dp-title num">{year} 年</span>
          <button className="icon-btn sm" onClick={() => setYear((y) => y + 1)} aria-label="下一年">
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="dp-months dp-anim" key={year}>
          {MONTHS.map((label, i) => {
            const ym = `${year}-${String(i + 1).padStart(2, '0')}`;
            const selected = ym === value;
            const isNow = ym === nowYm;
            const hasData = activeMonths?.has(ym);
            return (
              <button
                key={ym}
                className={cls('dp-month', selected && 'selected', isNow && 'today')}
                onClick={() => {
                  haptic();
                  onChange(ym);
                  onClose();
                }}
              >
                <span>{label}</span>
                {hasData && <i className="dp-dot" />}
              </button>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}

/** 自定义日期/日期时间选择弹窗（替代原生 input[type="date" / "datetime-local"]） */
export function DateTimePickerSheet({
  open,
  value,
  withTime = false,
  clearable = false,
  title = '选择日期',
  onChange,
  onClose,
}: {
  open: boolean;
  value: string; // YYYY-MM-DD or YYYY-MM-DD HH:mm
  withTime?: boolean;
  clearable?: boolean;
  title?: string;
  onChange: (val: string) => void;
  onClose: () => void;
}) {
  const parsed = value ? dayjs(value) : dayjs();
  const [view, setView] = useState(() => parsed.startOf('month'));
  const [day, setDay] = useState(() => parsed.format('YYYY-MM-DD'));
  const [hour, setHour] = useState(() => parsed.hour());
  const [minute, setMinute] = useState(() => parsed.minute());

  useEffect(() => {
    if (!open) return;
    const d = value ? dayjs(value) : dayjs();
    setView(d.startOf('month'));
    setDay(d.format('YYYY-MM-DD'));
    setHour(d.hour());
    setMinute(d.minute());
  }, [open, value]);

  const cells = useMemo(() => {
    const first = view.startOf('month');
    const offset = first.day();
    const total = view.daysInMonth();
    const list: (string | null)[] = Array(offset).fill(null);
    for (let i = 1; i <= total; i++) {
      list.push(first.date(i).format('YYYY-MM-DD'));
    }
    return list;
  }, [view]);

  const todayStr = dayjs().format('YYYY-MM-DD');
  const yestStr = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
  const prevStr = dayjs().subtract(2, 'day').format('YYYY-MM-DD');

  const commit = (dStr = day, h = hour, m = minute) => {
    haptic();
    const out = withTime ? `${dStr} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : dStr;
    onChange(out);
    onClose();
  };

  const quickPick = (dStr: string) => {
    haptic();
    setDay(dStr);
    setView(dayjs(dStr).startOf('month'));
    if (!withTime) commit(dStr);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      right={
        <div className="dp-head-actions">
          {clearable && value && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                onChange('');
                onClose();
              }}
            >
              清除
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => commit()}>
            确定
          </button>
        </div>
      }
    >
      <div className="dp">
        <div className="dp-shortcuts">
          {[
            { l: '今天', v: todayStr },
            { l: '昨天', v: yestStr },
            { l: '前天', v: prevStr },
          ].map((s) => (
            <button key={s.v} className={cls('pill', day === s.v && 'active')} onClick={() => quickPick(s.v)}>
              {s.l}
            </button>
          ))}
        </div>

        <div className="dp-nav">
          <button className="icon-btn sm" onClick={() => setView((v) => v.subtract(1, 'month'))} aria-label="上个月">
            <ChevronLeft size={18} />
          </button>
          <span className="dp-title num">{view.format('YYYY年 M月')}</span>
          <button className="icon-btn sm" onClick={() => setView((v) => v.add(1, 'month'))} aria-label="下个月">
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="dp-weeks">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="dp-days dp-anim" key={view.format('YYYY-MM')}>
          {cells.map((c, idx) =>
            c ? (
              <button
                key={c}
                className={cls('dp-day num', c === day && 'selected', c === todayStr && 'today')}
                onClick={() => {
                  haptic();
                  setDay(c);
                  if (!withTime) commit(c);
                }}
              >
                {parseInt(c.slice(8, 10))}
              </button>
            ) : (
              <span key={`e-${idx}`} />
            ),
          )}
        </div>

        {withTime && (
          <div className="dp-time">
            <div className="dp-time-label">
              <Clock size={15} />
              <span>时间</span>
            </div>
            <div className="dp-time-ctrls">
              <div className="dp-stepper">
                <button onClick={() => setHour((h) => (h + 23) % 24)}>−</button>
                <span className="num">{String(hour).padStart(2, '0')}</span>
                <button onClick={() => setHour((h) => (h + 1) % 24)}>+</button>
              </div>
              <em className="dp-colon">:</em>
              <div className="dp-stepper">
                <button onClick={() => setMinute((m) => (m + 55) % 60)}>−</button>
                <span className="num">{String(minute).padStart(2, '0')}</span>
                <button onClick={() => setMinute((m) => (m + 5) % 60)}>+</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
