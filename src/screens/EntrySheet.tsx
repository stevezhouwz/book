import { useMemo, useRef, useState } from 'react';
import { ArrowDown, BookmarkPlus, BookOpen, CalendarClock, Check, ChevronDown, ChevronRight, Delete, MoreHorizontal, Receipt, RotateCcw, Settings2, Trash2, X } from 'lucide-react';
import dayjs from 'dayjs';
import { Sheet } from '../components/Sheet';
import { Segmented } from '../components/ui';
import { DateTimePickerSheet } from '../components/DatePickers';
import { useApp, type EntryReq } from '../lib/store';
import { CatIcon, Icon } from '../lib/icons';
import { accountBalances } from '../lib/stats';
import type { Transaction, TxTemplate, TxType } from '../lib/types';
import { centsToInput, clampMoneyInput, cls, evalExpr, fmt, haptic, now, uid } from '../lib/utils';

export function EntrySheet() {
  const entry = useApp((s) => s.entry);
  const close = useApp((s) => s.closeEntry);
  const last = useRef<EntryReq | null>(entry);
  if (entry) last.current = entry;
  return (
    <Sheet open={!!entry} onClose={close} className="entry-sheet">
      {last.current && <EntryForm key={last.current.key} req={last.current} />}
    </Sheet>
  );
}

const TYPE_OPTS: { value: TxType; label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '转账' },
];

const QUICK_NOTES: Record<TxType, string[]> = {
  expense: ['早餐', '午餐', '晚餐', '咖啡', '打车', '网购', '日用品'],
  income: ['工资', '奖金', '报销', '理财收益', '红包'],
  transfer: ['信用卡还款', '存钱', '零花钱'],
};

function EntryForm({ req }: { req: EntryReq }) {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const templates = useApp((s) => s.settings.templates ?? []);
  const defaultLedgerId = useApp((s) => s.settings.currentLedgerId || 'default');
  const { saveTx, deleteTx, closeEntry, updateSettings, toast, confirm, push } = useApp.getState();

  const editing = req.tx ?? null;
  const init: Partial<Transaction> = editing ?? req.preset ?? {};
  const accounts = useMemo(
    () =>
      data.accounts
        .filter((a) => !a.archived || a.id === init.accountId || a.id === init.toAccountId)
        .sort((a, b) => a.sort - b.sort),
    [data.accounts], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const balances = useMemo(() => accountBalances(data), [data]);
  const lastAcc = localStorage.getItem('lumen.lastAccount');

  const [type, setType] = useState<TxType>(init.type ?? 'expense');
  const [expr, setExpr] = useState(init.amount ? centsToInput(init.amount) : '');
  const [catId, setCatId] = useState<string | null>(init.categoryId ?? null);
  const [accId, setAccId] = useState<string>(
    init.accountId ?? (accounts.find((a) => a.id === lastAcc) ? lastAcc! : accounts[0]?.id ?? ''),
  );
  const [toId, setToId] = useState<string>(init.toAccountId ?? accounts.find((a) => a.id !== accId)?.id ?? '');
  const [ledgerId, setLedgerId] = useState<string>(init.ledgerId ?? defaultLedgerId);
  const [date, setDate] = useState(init.date ?? now());
  const [note, setNote] = useState(init.note ?? '');
  const [reimbursable, setReimbursable] = useState(!!init.reimbursable);
  const [reimbursed, setReimbursed] = useState(!!init.reimbursed);
  const [refundAmount, setRefundAmount] = useState(init.refundAmount ?? 0);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundInput, setRefundInput] = useState('');
  const [noteFocused, setNoteFocused] = useState(false);
  const [picker, setPicker] = useState<null | 'acc' | 'to' | 'ledger'>(null);
  const [subParentId, setSubParentId] = useState<string | null>(null);
  const [dateOpen, setDateOpen] = useState(false);

  const cats = useMemo(
    () => data.categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')).sort((a, b) => a.sort - b.sort),
    [data.categories, type],
  );
  const topCats = useMemo(() => cats.filter((c) => !c.parentId), [cats]);
  const effCat = cats.some((c) => c.id === catId) ? catId : topCats[0]?.id ?? null;
  const effCatObj = cats.find((c) => c.id === effCat);
  const activeParentId = effCatObj?.parentId || effCatObj?.id || null;
  const subMenuParent = subParentId ? topCats.find((c) => c.id === subParentId) : null;
  const subMenuChildren = subParentId ? cats.filter((c) => c.parentId === subParentId) : [];
  const curLedger = data.ledgers.find((l) => l.id === ledgerId) ?? data.ledgers[0];

  /** 基于历史账单的备注智能联想（输入关键词如「晚饭」时自动带出「晚饭麦当劳」） */
  const noteSuggestions = useMemo(() => {
    const map = new Map<string, { text: string; sameType: boolean; count: number; lastAt: number }>();
    for (const t of data.transactions) {
      const txt = t.note.trim();
      if (!txt) continue;
      const prev = map.get(txt);
      const same = t.type === type;
      if (prev) {
        prev.count += 1;
        if (same) prev.sameType = true;
        if (t.createdAt > prev.lastAt) prev.lastAt = t.createdAt;
      } else {
        map.set(txt, { text: txt, sameType: same, count: 1, lastAt: t.createdAt });
      }
    }
    const q = note.trim().toLowerCase();
    const all = [...map.values()];
    if (!q) {
      return all
        .filter((x) => x.sameType)
        .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
        .slice(0, 6)
        .map((x) => x.text);
    }
    return all
      .filter((x) => x.text.toLowerCase().includes(q) && x.text.toLowerCase() !== q)
      .sort((a, b) => {
        const aPre = a.text.toLowerCase().startsWith(q) ? 1 : 0;
        const bPre = b.text.toLowerCase().startsWith(q) ? 1 : 0;
        if (aPre !== bPre) return bPre - aPre;
        if (a.sameType !== b.sameType) return a.sameType ? -1 : 1;
        return b.count - a.count || b.lastAt - a.lastAt;
      })
      .slice(0, 8)
      .map((x) => x.text);
  }, [data.transactions, type, note]);

  const hasOp = /^-?\d+(\.\d+)?[+-]\d/.test(expr);
  const amount = evalExpr(expr);

  const press = (k: string) => {
    haptic(6);
    setExpr((prev) => {
      if (k === 'del') return prev.slice(0, -1);
      if (k === '+' || k === '-') {
        // 允许直接以负号开头输入负数金额（如 -50 用于冲销/亏损）
        if (!prev) return k === '-' ? '-' : prev;
        if (prev === '-') return k === '+' ? '' : prev;
        if (/[+-]$/.test(prev)) return prev.slice(0, -1) + k;
        if (/\.$/.test(prev)) prev = prev.slice(0, -1);
        return prev + k;
      }
      const seg = prev.split(/[+-]/).pop() ?? '';
      if (k === '.') {
        if (seg.includes('.')) return prev;
        return prev + (seg === '' ? '0.' : '.');
      }
      if (seg.includes('.') && seg.split('.')[1].length >= 2) return prev;
      if (seg === '0') return prev.slice(0, -1) + k;
      if (seg.replace('.', '').length >= 9) return prev;
      return prev + k;
    });
  };

  const save = (again: boolean) => {
    if (hasOp) {
      setExpr(amount !== 0 ? centsToInput(amount) : '');
      return;
    }
    if (amount === 0) return toast('请输入非零金额', 'warn');
    if (type === 'transfer' && amount < 0) return toast('转账金额需为正数', 'warn');
    if (!accId) return toast('请先添加一个账户', 'warn');
    if (type === 'transfer' && (!toId || toId === accId)) return toast('请选择不同的转出 / 转入账户', 'warn');
    if (type !== 'transfer' && !effCat) return toast('请选择分类', 'warn');
    const tx: Transaction = {
      id: editing?.id ?? uid(),
      type,
      amount,
      categoryId: type === 'transfer' ? null : effCat,
      accountId: accId,
      toAccountId: type === 'transfer' ? toId : null,
      ledgerId,
      date,
      note: note.trim(),
      recurringId: editing?.recurringId ?? null,
      reimbursable: type === 'expense' ? reimbursable : false,
      reimbursed: type === 'expense' && reimbursable ? reimbursed : false,
      refundAmount: type === 'expense' ? Math.min(amount, Math.max(0, refundAmount)) : 0,
      createdAt: editing?.createdAt ?? Date.now(),
    };
    localStorage.setItem('lumen.lastAccount', accId);
    haptic(15);
    toast(editing ? '已更新' : again ? '已保存，继续记下一笔' : '记账成功', 'success');
    saveTx(tx);
    if (again) {
      setExpr('');
      setNote('');
      setReimbursable(false);
      setReimbursed(false);
      setRefundAmount(0);
    } else closeEntry();
  };

  const applyTemplate = (t: TxTemplate) => {
    haptic(8);
    setType(t.type);
    setExpr(t.amount > 0 ? centsToInput(t.amount) : '');
    setCatId(t.categoryId);
    if (accounts.some((a) => a.id === t.accountId)) setAccId(t.accountId);
    if (t.toAccountId && accounts.some((a) => a.id === t.toAccountId)) setToId(t.toAccountId);
    setNote(t.note);
    toast(`已套用「${t.name}」`, 'info');
  };

  const saveAsTemplate = () => {
    if (amount === 0) return toast('请先输入金额再存为模板', 'warn');
    const name = (note.trim() || effCatObj?.name || (type === 'transfer' ? '快捷转账' : '快捷账单')).slice(0, 10);
    const tpl: TxTemplate = {
      id: uid(),
      name,
      type,
      amount,
      categoryId: type === 'transfer' ? null : effCat,
      accountId: accId,
      toAccountId: type === 'transfer' ? toId : null,
      note: note.trim(),
    };
    const next = [tpl, ...templates].slice(0, 12);
    updateSettings({ templates: next });
    haptic(10);
    toast(`已保存模板「${name}」`, 'success');
  };

  const removeTemplate = (id: string) => {
    updateSettings({ templates: templates.filter((x) => x.id !== id) });
    haptic(6);
  };

  const cycleReimburse = () => {
    haptic(6);
    if (!reimbursable) {
      setReimbursable(true);
      setReimbursed(false);
    } else if (!reimbursed) {
      setReimbursed(true);
    } else {
      setReimbursable(false);
      setReimbursed(false);
    }
  };

  const addRefund = () => {
    const addCents = evalExpr(refundInput);
    if (addCents <= 0) return toast('请输入正确的退款金额', 'warn');
    const next = Math.min(amount, refundAmount + addCents);
    setRefundAmount(next);
    setRefundInput('');
    setRefundOpen(false);
    haptic(10);
    toast(`已登记退款 ${cur}${fmt(addCents)}，点 ✓ 保存生效`, 'success');
  };

  const remove = async () => {
    if (!editing) return;
    if (await confirm({ title: '删除这笔账单？', message: '删除后无法恢复', okText: '删除', danger: true })) {
      deleteTx(editing.id);
      closeEntry();
      toast('已删除');
    }
  };

  const manageCats = () => {
    closeEntry();
    setTimeout(() => push('categories'), 360);
  };

  const d = dayjs(date);
  const dateText = d.isSame(dayjs(), 'day')
    ? `今天 ${d.format('HH:mm')}`
    : d.isSame(dayjs().subtract(1, 'day'), 'day')
      ? `昨天 ${d.format('HH:mm')}`
      : d.format('M月D日 HH:mm');
  const acc = data.accounts.find((a) => a.id === accId);
  const toAcc = data.accounts.find((a) => a.id === toId);

  return (
    <div className="entry">
      <div className="entry-top">
        <Segmented value={type} options={TYPE_OPTS} onChange={setType} className={`seg-${type}`} />
        <button className="chip chip-ledger" onClick={() => setPicker('ledger')} aria-label="选择账本">
          <BookOpen size={13} />
          <span>{curLedger?.name ?? '默认账本'}</span>
        </button>
        {editing && (
          <button className="icon-btn danger-soft" onClick={remove} aria-label="删除">
            <Trash2 size={18} />
          </button>
        )}
      </div>

      {!noteFocused && templates.length > 0 && (
        <div className="tpl-bar" aria-label="常用模板">
          {templates.map((t) => (
            <div key={t.id} className="tpl-pill">
              <button type="button" className="tpl-pill-btn" onClick={() => applyTemplate(t)}>
                <span>{t.name}</span>
                <b className="num">
                  {cur}
                  {fmt(t.amount, { decimals: false })}
                </b>
              </button>
              <button
                type="button"
                className="tpl-pill-del"
                aria-label={`删除模板 ${t.name}`}
                onClick={() => removeTemplate(t.id)}
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className={cls('entry-amount', type)}>
        <div className="entry-expr">{hasOp ? expr : '\u00a0'}</div>
        <div className="entry-value num">
          <span className="entry-cur">{cur}</span>
          {expr ? (hasOp ? fmt(amount) : expr) : <span className="placeholder">0.00</span>}
        </div>
      </div>

      {type !== 'transfer' ? (
        <div className={cls('cat-grid dp-anim', noteFocused && 'compact-hide')} key={type}>
          {topCats.map((c) => {
            const hasSub = cats.some((k) => k.parentId === c.id);
            const isActive = activeParentId === c.id;
            const label = isActive && effCatObj?.parentId ? `${c.name}-${effCatObj.name}` : c.name;
            return (
              <button
                key={c.id}
                className={cls('cat-cell', isActive && 'active')}
                onClick={() => {
                  haptic();
                  setCatId(c.id);
                  if (hasSub) setSubParentId(c.id);
                }}
                style={{ ['--c' as string]: c.color }}
              >
                <span className="cat-cell-ico">
                  <CatIcon icon={c.icon} color={c.color} size={42} />
                  {hasSub && (
                    <span className="sub-dot" aria-hidden="true">
                      <MoreHorizontal size={10} strokeWidth={2.8} />
                    </span>
                  )}
                </span>
                <span className="cat-cell-name">{label}</span>
              </button>
            );
          })}
          <button className="cat-cell" onClick={manageCats}>
            <span className="cat-icon cat-manage">
              <Settings2 size={19} />
            </span>
            <span>管理</span>
          </button>
        </div>
      ) : (
        <div className={cls('transfer-box dp-anim', noteFocused && 'compact-hide')} key="transfer">
          <button className="transfer-acc card" onClick={() => setPicker('acc')}>
            <small>转出</small>
            {acc ? <AccChip name={acc.name} icon={acc.icon} color={acc.color} /> : '选择账户'}
            <span className="num muted">
              {cur}
              {fmt(balances[accId] ?? 0)}
            </span>
          </button>
          <button
            className="transfer-swap"
            aria-label="互换转出与转入账户"
            onClick={() => {
              setAccId(toId);
              setToId(accId);
            }}
          >
            <ArrowDown size={17} />
          </button>
          <button className="transfer-acc card" onClick={() => setPicker('to')}>
            <small>转入</small>
            {toAcc ? <AccChip name={toAcc.name} icon={toAcc.icon} color={toAcc.color} /> : '选择账户'}
            <span className="num muted">
              {cur}
              {fmt(balances[toId] ?? 0)}
            </span>
          </button>
        </div>
      )}

      <div className="quick-notes">
        {type === 'expense' && !noteFocused && (
          <button
            type="button"
            className={cls('qtag qtag-feature', reimbursable && !reimbursed && 'active-warn', reimbursable && reimbursed && 'active-ok')}
            onClick={cycleReimburse}
          >
            <Receipt size={12} />
            {reimbursable ? (reimbursed ? '已报销' : '待报销') : '报销'}
          </button>
        )}
        {editing && type === 'expense' && !noteFocused && (
          <button
            type="button"
            className={cls('qtag qtag-feature', refundAmount > 0 && 'active')}
            onClick={() => setRefundOpen(!refundOpen)}
          >
            <RotateCcw size={12} />
            {refundAmount > 0 ? `已退 ${cur}${fmt(refundAmount, { decimals: false })}` : '退款'}
          </button>
        )}
        {!noteFocused && (
          <button type="button" className="qtag qtag-feature" onClick={saveAsTemplate}>
            <BookmarkPlus size={12} />
            存模板
          </button>
        )}
        {QUICK_NOTES[type].map((tag) => (
          <button
            key={tag}
            className={cls('qtag', note === tag && 'active')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              haptic();
              setNote(note === tag ? '' : tag);
            }}
          >
            {tag}
          </button>
        ))}
      </div>

      {refundOpen && editing && type === 'expense' && (
        <div className="refund-box card">
          <input
            type="text"
            inputMode="decimal"
            value={refundInput}
            placeholder={`输入退款金额（最多 ${fmt(Math.max(0, amount - refundAmount))}）`}
            onChange={(e) => setRefundInput(clampMoneyInput(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addRefund();
            }}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={addRefund}>
            确定退款
          </button>
          {refundAmount > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setRefundAmount(0);
                setRefundOpen(false);
                toast('已清空退款，点 ✓ 保存生效', 'info');
              }}
            >
              清空
            </button>
          )}
        </div>
      )}

      {noteFocused && noteSuggestions.length > 0 && (
        <div className="note-suggest" role="listbox" aria-label="历史备注联想">
          {noteSuggestions.map((s) => {
            const q = note.trim();
            const idx = q ? s.toLowerCase().indexOf(q.toLowerCase()) : -1;
            return (
              <button
                key={s}
                type="button"
                className="qtag qtag-hist"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  haptic(6);
                  setNote(s);
                }}
              >
                {idx >= 0 ? (
                  <>
                    {s.slice(0, idx)}
                    <mark>{s.slice(idx, idx + q.length)}</mark>
                    {s.slice(idx + q.length)}
                  </>
                ) : (
                  s
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="entry-meta">
        {type !== 'transfer' && !noteFocused && (
          <button className="chip" onClick={() => setPicker('acc')}>
            {acc ? <AccChip name={acc.name} icon={acc.icon} color={acc.color} /> : '选择账户'}
            <ChevronDown size={13} />
          </button>
        )}
        {!noteFocused && (
          <button className="chip" onClick={() => setDateOpen(true)}>
            <CalendarClock size={14} />
            {dateText}
          </button>
        )}
        <input
          className="note-input"
          placeholder="备注…"
          value={note}
          maxLength={60}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
          onChange={(e) => setNote(e.target.value)}
        />
        {noteFocused && (
          <button
            className="btn btn-primary btn-sm"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              (document.activeElement as HTMLElement | null)?.blur();
              setNoteFocused(false);
            }}
          >
            完成
          </button>
        )}
      </div>

      <div className={cls('keypad-tray', noteFocused && 'compact-hide')}>
        <div className="keypad">
          {['1', '2', '3', 'del', '4', '5', '6', '+', '7', '8', '9', '-', '.', '0', 'again', 'ok'].map((k) => {
            if (k === 'del')
              return (
                <button
                  key={k}
                  className="key key-fn"
                  aria-label="退格"
                  onClick={() => press('del')}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setExpr('');
                  }}
                >
                  <Delete size={21} />
                </button>
              );
            if (k === 'again')
              return (
                <button key={k} className="key key-fn key-text" onClick={() => save(true)} disabled={!!editing}>
                  再记
                </button>
              );
            if (k === 'ok')
              return (
                <button key={k} className={cls('key key-ok', type)} aria-label={hasOp ? '计算结果' : '保存账单'} onClick={() => save(false)}>
                  {hasOp ? '=' : <Check size={24} strokeWidth={2.6} />}
                </button>
              );
            return (
              <button key={k} className={cls('key', (k === '+' || k === '-') && 'key-fn')} onClick={() => press(k)}>
                {k}
              </button>
            );
          })}
        </div>
      </div>

      <Sheet
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker === 'ledger' ? '选择账本' : picker === 'to' ? '转入账户' : '选择账户'}
      >
        <div className="acc-pick">
          {picker === 'ledger'
            ? data.ledgers
                .filter((l) => !l.archived || l.id === ledgerId)
                .sort((a, b) => a.sort - b.sort)
                .map((l) => {
                  const sel = ledgerId === l.id;
                  return (
                    <button
                      key={l.id}
                      className={cls('acc-pick-item', sel && 'active')}
                      onClick={() => {
                        setLedgerId(l.id);
                        setPicker(null);
                      }}
                    >
                      <CatIcon icon={l.icon || 'wallet'} color={l.color || '#2563EB'} size={38} />
                      <span className="acc-pick-name">{l.name}</span>
                      {sel && <Check size={18} className="accent" />}
                    </button>
                  );
                })
            : accounts.map((a) => {
                const sel = picker === 'to' ? toId === a.id : accId === a.id;
                return (
                  <button
                    key={a.id}
                    className={cls('acc-pick-item', sel && 'active')}
                    onClick={() => {
                      if (picker === 'to') setToId(a.id);
                      else setAccId(a.id);
                      setPicker(null);
                    }}
                  >
                    <CatIcon icon={a.icon} color={a.color} size={38} />
                    <span className="acc-pick-name">{a.name}</span>
                    <span className="num muted">
                      {cur}
                      {fmt(balances[a.id] ?? 0)}
                    </span>
                    {sel && <Check size={18} className="accent" />}
                  </button>
                );
              })}
          {picker !== 'ledger' && !accounts.length && <p className="muted center">还没有账户，请先到「资产」页添加</p>}
        </div>
      </Sheet>

      <Sheet
        open={!!subMenuParent}
        onClose={() => setSubParentId(null)}
        title={subMenuParent?.name ?? '选择子分类'}
      >
        {subMenuParent && (
          <div className="sub-pick">
            <button
              className={cls('sub-pick-row', effCat === subMenuParent.id && 'active')}
              onClick={() => {
                haptic();
                setCatId(subMenuParent.id);
                setSubParentId(null);
              }}
            >
              <CatIcon icon={subMenuParent.icon} color={subMenuParent.color} size={36} />
              <span>{subMenuParent.name}</span>
              <ChevronRight size={17} className="muted" />
            </button>
            {subMenuChildren.map((sc) => (
              <button
                key={sc.id}
                className={cls('sub-pick-row', effCat === sc.id && 'active')}
                onClick={() => {
                  haptic();
                  setCatId(sc.id);
                  setSubParentId(null);
                }}
              >
                <CatIcon icon={sc.icon} color={sc.color || subMenuParent.color} size={36} />
                <span>
                  {subMenuParent.name}-{sc.name}
                </span>
                <ChevronRight size={17} className="muted" />
              </button>
            ))}
          </div>
        )}
      </Sheet>

      <DateTimePickerSheet
        open={dateOpen}
        value={date}
        withTime
        title="选择记账时间"
        onChange={setDate}
        onClose={() => setDateOpen(false)}
      />
    </div>
  );
}

function AccChip({ name, icon, color }: { name: string; icon: string; color: string }) {
  return (
    <span className="acc-chip">
      <span className="acc-chip-dot" style={{ background: color }}>
        <Icon name={icon} size={11} />
      </span>
      {name}
    </span>
  );
}
