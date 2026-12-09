import { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus } from 'lucide-react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { FREQ_LABEL } from '../lib/recurring';
import { PageShell, Empty, Segmented, Switch } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { DateTimePickerSheet } from '../components/DatePickers';
import { CatIcon } from '../lib/icons';
import type { Frequency, Recurring, TxType } from '../lib/types';
import { centsToInput, clampMoneyInput, cls, fmt, today, uid } from '../lib/utils';

export function RecurringPage() {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const saveRecurring = useApp((s) => s.saveRecurring);
  const [editor, setEditor] = useState<Recurring | 'new' | null>(null);
  const catMap = new Map(data.categories.map((c) => [c.id, c]));
  const accMap = new Map(data.accounts.map((a) => [a.id, a]));
  const list = [...data.recurring].sort((a, b) => b.enabled - a.enabled || (a.nextDate < b.nextDate ? -1 : 1));

  return (
    <PageShell
      title="周期记账"
      right={
        <button className="icon-btn" onClick={() => setEditor('new')} aria-label="新建周期账单">
          <Plus size={22} />
        </button>
      }
    >
      <p className="page-tip">房租、会员订阅、工资等固定收支，到期后打开 App 会自动记账。</p>
      {list.length === 0 ? (
        <Empty
          icon="repeat"
          text="还没有周期账单"
          action={
            <button className="btn btn-primary" onClick={() => setEditor('new')}>
              新建周期账单
            </button>
          }
        />
      ) : (
        <div className="card">
          {list.map((r) => {
            const c = catMap.get(r.categoryId ?? '');
            const title = r.note || (r.type === 'transfer' ? '定期转账' : c?.name ?? '未分类');
            const icon = r.type === 'transfer' ? 'transfer' : c?.icon ?? 'more';
            const color = r.type === 'transfer' ? '#4676A6' : c?.color ?? '#787570';
            const ended = !!r.endDate && r.nextDate > r.endDate;
            return (
              <div key={r.id} className={cls('rec-row', !r.enabled && 'off')} onClick={() => setEditor(r)}>
                <CatIcon icon={icon} color={color} size={40} />
                <div className="rec-main">
                  <div className="rec-title">{title}</div>
                  <div className="rec-sub">
                    {FREQ_LABEL[r.frequency]} · {accMap.get(r.accountId)?.name ?? '账户已删除'} ·{' '}
                    {ended ? '已结束' : `下次 ${dayjs(r.nextDate).format('M月D日')}`}
                  </div>
                </div>
                <div className={`rec-amt num ${r.type}`}>
                  {r.type === 'expense' ? '-' : r.type === 'income' ? '+' : ''}
                  {cur}
                  {fmt(r.amount)}
                </div>
                <Switch on={!!r.enabled} onChange={(v) => saveRecurring({ ...r, enabled: v ? 1 : 0 })} />
              </div>
            );
          })}
        </div>
      )}
      <RecurringEditor value={editor} onClose={() => setEditor(null)} />
    </PageShell>
  );
}

const FREQS: { value: Frequency; label: string }[] = [
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' },
];

function RecurringEditor({ value, onClose }: { value: Recurring | 'new' | null; onClose: () => void }) {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const { saveRecurring, deleteRecurring, toast, confirm } = useApp.getState();
  const editing = value && value !== 'new' ? value : null;

  const [type, setType] = useState<TxType>('expense');
  const [amt, setAmt] = useState('');
  const [catId, setCatId] = useState<string | null>(null);
  const [accId, setAccId] = useState('');
  const [toId, setToId] = useState('');
  const [freq, setFreq] = useState<Frequency>('monthly');
  const [next, setNext] = useState(today());
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [dateTarget, setDateTarget] = useState<null | 'next' | 'end'>(null);

  const accounts = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort);
  const cats = useMemo(
    () => data.categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')).sort((a, b) => a.sort - b.sort),
    [data.categories, type],
  );

  useEffect(() => {
    if (!value) return;
    const r = editing;
    setType(r?.type ?? 'expense');
    setAmt(r ? centsToInput(r.amount) : '');
    setCatId(r?.categoryId ?? null);
    setAccId(r?.accountId ?? accounts[0]?.id ?? '');
    setToId(r?.toAccountId ?? accounts[1]?.id ?? '');
    setFreq(r?.frequency ?? 'monthly');
    setNext(r?.nextDate ?? today());
    setEnd(r?.endDate ?? '');
    setNote(r?.note ?? '');
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const effCat = cats.some((c) => c.id === catId) ? catId : cats[0]?.id ?? null;

  const save = () => {
    const amount = Math.round((parseFloat(amt) || 0) * 100);
    if (amount <= 0) return toast('请输入金额', 'warn');
    if (!accId) return toast('请选择账户', 'warn');
    if (type === 'transfer' && (!toId || toId === accId)) return toast('请选择不同的转入账户', 'warn');
    saveRecurring({
      id: editing?.id ?? uid(),
      type,
      amount,
      categoryId: type === 'transfer' ? null : effCat,
      accountId: accId,
      toAccountId: type === 'transfer' ? toId : null,
      note: note.trim(),
      frequency: freq,
      nextDate: next,
      endDate: end || null,
      enabled: editing?.enabled ?? 1,
      createdAt: editing?.createdAt ?? Date.now(),
    });
    onClose();
  };

  const remove = async () => {
    if (!editing) return;
    if (await confirm({ title: '删除该周期账单？', message: '已生成的流水不会被删除', okText: '删除', danger: true })) {
      deleteRecurring(editing.id);
      onClose();
    }
  };

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={editing ? '编辑周期账单' : '新建周期账单'}
      right={
        <button className="btn btn-primary btn-sm" onClick={save}>
          保存
        </button>
      }
    >
      <div className="form">
        <Segmented
          value={type}
          options={[
            { value: 'expense', label: '支出' },
            { value: 'income', label: '收入' },
            { value: 'transfer', label: '转账' },
          ]}
          onChange={setType}
          className={`seg-${type}`}
        />
        <label className="field big-input">
          <span>金额</span>
          <div className="big-input-row">
            <em>{cur}</em>
            <input value={amt} inputMode="decimal" placeholder="0" onChange={(e) => setAmt(clampMoneyInput(e.target.value))} />
          </div>
        </label>
        {type !== 'transfer' && (
          <div className="field">
            <span>分类</span>
            <div className="chips">
              {cats.map((c) => (
                <button key={c.id} className={cls('pill', effCat === c.id && 'active')} onClick={() => setCatId(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <span>{type === 'transfer' ? '转出账户' : '账户'}</span>
          <div className="chips">
            {accounts.map((a) => (
              <button key={a.id} className={cls('pill', accId === a.id && 'active')} onClick={() => setAccId(a.id)}>
                {a.name}
              </button>
            ))}
          </div>
        </div>
        {type === 'transfer' && (
          <div className="field">
            <span>转入账户</span>
            <div className="chips">
              {accounts.map((a) => (
                <button key={a.id} className={cls('pill', toId === a.id && 'active')} onClick={() => setToId(a.id)}>
                  {a.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <span>重复频率</span>
          <Segmented value={freq} options={FREQS} onChange={setFreq} />
        </div>
        <div className="field-grid">
          <div className="field">
            <span>{editing ? '下次记账日期' : '首次记账日期'}</span>
            <button className="date-btn" onClick={() => setDateTarget('next')}>
              <Calendar size={15} className="muted" />
              <span className="num">{dayjs(next).format('YYYY/MM/DD')}</span>
            </button>
          </div>
          <div className="field">
            <span>结束日期（可选）</span>
            <button className="date-btn" onClick={() => setDateTarget('end')}>
              <Calendar size={15} className="muted" />
              <span className={cls('num', !end && 'muted')}>{end ? dayjs(end).format('YYYY/MM/DD') : '永不结束'}</span>
            </button>
          </div>
        </div>
        <label className="field">
          <span>备注</span>
          <input value={note} maxLength={30} placeholder="如：房租、视频会员" onChange={(e) => setNote(e.target.value)} />
        </label>
        {editing && (
          <button className="btn btn-danger-soft block" onClick={remove}>
            删除周期账单
          </button>
        )}
      </div>
      <DateTimePickerSheet
        open={dateTarget !== null}
        value={dateTarget === 'end' ? end : next}
        clearable={dateTarget === 'end'}
        title={dateTarget === 'end' ? '选择结束日期' : '选择记账日期'}
        onChange={(v) => {
          if (dateTarget === 'end') setEnd(v);
          else if (v) setNext(v);
        }}
        onClose={() => setDateTarget(null)}
      />
    </Sheet>
  );
}
