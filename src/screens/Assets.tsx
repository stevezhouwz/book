import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeftRight, Eye, EyeOff, Pencil, Plus } from 'lucide-react';
import { useApp } from '../lib/store';
import { accountBalances, groupByDay, totals } from '../lib/stats';
import { ACCOUNT_TYPES, PALETTE, accountTypeLabel } from '../lib/defaults';
import { Icon } from '../lib/icons';
import { Sheet } from '../components/Sheet';
import { Empty, PageShell, Switch } from '../components/ui';
import { Amount } from '../components/Amount';
import { TxItem } from '../components/TxItem';
import type { Account, AccountType } from '../lib/types';
import { centsToInput, clampMoneyInput, cls, dayLabel, fmt, uid } from '../lib/utils';

const GROUPS: { title: string; types: AccountType[] }[] = [
  { title: '资金账户', types: ['cash', 'debit', 'alipay', 'wechat', 'other'] },
  { title: '信用账户', types: ['credit'] },
  { title: '投资理财', types: ['invest'] },
];

export function Assets() {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const masked = useApp((s) => !!s.settings.hideAmounts);
  const updateSettings = useApp((s) => s.updateSettings);
  const push = useApp((s) => s.push);
  const openEntry = useApp((s) => s.openEntry);
  const [editor, setEditor] = useState<Account | 'new' | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  const balances = useMemo(() => accountBalances(data), [data]);
  const visible = data.accounts.filter((a) => showHidden || !a.archived).sort((a, b) => a.sort - b.sort);
  const hiddenCount = data.accounts.filter((a) => a.archived).length;

  let assets = 0, debts = 0;
  data.accounts.forEach((a) => {
    const b = balances[a.id] ?? 0;
    if (b >= 0) assets += b;
    else debts += -b;
  });

  return (
    <div className="screen-inner">
      <header className="screen-head">
        <h1>资产</h1>
      </header>

      {/* 深翡翠海蓝液态玻璃净资产主卡 */}
      <section className="hero hero-assets">
        <div className="hero-top">
          <span className="hero-label">净资产</span>
          <button
            className="hero-eye"
            aria-label={masked ? '显示金额' : '隐藏金额'}
            aria-pressed={masked}
            onClick={() => updateSettings({ hideAmounts: !masked })}
          >
            {masked ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        <div className="hero-amount hero-amount-lg">
          <Amount cents={assets - debts} currency={cur} masked={masked} animate />
        </div>
        {(assets > 0 || debts > 0) && (
          <div className="ratio-bar" aria-hidden="true">
            <i style={{ width: `${(assets / (assets + debts)) * 100}%` }} />
          </div>
        )}
        <div className="hero-pills">
          <div className="hero-pill">
            <span>总资产</span>
            <Amount cents={assets} currency={cur} masked={masked} className="hero-pill-val" />
          </div>
          <div className="hero-pill">
            <span>总负债</span>
            <Amount cents={debts} currency={cur} masked={masked} className="hero-pill-val" />
          </div>
        </div>
      </section>

      <div className="quick-actions">
        <button className="card quick quick-blue" onClick={() => openEntry({ preset: { type: 'transfer' } })}>
          <span className="quick-ico" style={{ background: '#2563EB' }}>
            <ArrowLeftRight size={18} />
          </span>
          转账
        </button>
        <button className="card quick quick-green" onClick={() => setEditor('new')}>
          <span className="quick-ico" style={{ background: '#059669' }}>
            <Plus size={18} />
          </span>
          添加账户
        </button>
      </div>

      {/* 2 列 Bento 柔和色相账户网格（无截断、无重复） */}
      {GROUPS.map((g) => {
        const list = visible.filter((a) => g.types.includes(a.type));
        if (!list.length) return null;
        const sum = list.reduce((s, a) => s + (balances[a.id] ?? 0), 0);
        return (
          <section key={g.title} className="group">
            <div className="group-title">
              <span>{g.title}</span>
              <Amount cents={sum} currency={cur} masked={masked} />
            </div>
            <div className={cls('acc-grid', list.length === 1 && 'single')}>
              {list.map((a) => {
                const bal = balances[a.id] ?? 0;
                const typeText = accountTypeLabel(a.type);
                const share = bal > 0 && assets > 0 ? `${Math.round((bal / assets) * 100)}%` : bal < 0 ? '负债' : '';
                return (
                  <button
                    key={a.id}
                    className={cls('acc-tile card', !!a.archived && 'archived')}
                    style={{ '--wc': a.color } as CSSProperties}
                    onClick={() => push('account', { id: a.id })}
                  >
                    <div className="wc-top">
                      <span className="wc-ico">
                        <Icon name={a.icon} size={17} />
                      </span>
                      {share && <span className={cls('wc-share num', bal < 0 && 'neg')}>{share}</span>}
                    </div>
                    <div className="acc-tile-name">
                      {a.name}
                      {a.name !== typeText && <small>{typeText}</small>}
                    </div>
                    <div className={cls('acc-tile-bal', bal < 0 && 'neg')}>
                      <Amount cents={bal} currency={cur} masked={masked} />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      {!data.accounts.length && <Empty icon="wallet" text="还没有账户" />}
      {hiddenCount > 0 && (
        <button className="btn btn-ghost block" onClick={() => setShowHidden(!showHidden)}>
          {showHidden ? '收起隐藏账户' : `显示 ${hiddenCount} 个隐藏账户`}
        </button>
      )}

      <AccountEditor value={editor} onClose={() => setEditor(null)} />
    </div>
  );
}

export function AccountEditor({ value, onClose }: { value: Account | 'new' | null; onClose: () => void }) {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const { saveAccount, deleteAccount, toast, confirm } = useApp.getState();
  const editing = value && value !== 'new' ? value : null;
  const balances = useMemo(() => accountBalances(data), [data]);

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('debit');
  const [color, setColor] = useState(PALETTE[7]);
  const [bal, setBal] = useState('');
  const [archived, setArchived] = useState(false);

  useEffect(() => {
    if (!value) return;
    if (value === 'new') {
      setName('');
      setType('debit');
      setColor(ACCOUNT_TYPES[1].color);
      setBal('');
      setArchived(false);
    } else {
      setName(value.name);
      setType(value.type);
      setColor(value.color);
      setBal(centsToInput(balances[value.id] ?? 0));
      setArchived(!!value.archived);
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const meta = ACCOUNT_TYPES.find((t) => t.type === type)!;

  const save = () => {
    if (!name.trim()) return toast('请输入账户名称', 'warn');
    const target = Math.round((parseFloat(bal) || 0) * 100);
    const flows = editing ? (balances[editing.id] ?? 0) - editing.initBalance : 0;
    saveAccount({
      id: editing?.id ?? uid(),
      name: name.trim(),
      type,
      icon: meta.icon,
      color,
      initBalance: target - flows,
      sort: editing?.sort ?? data.accounts.length,
      archived: archived ? 1 : 0,
      createdAt: editing?.createdAt ?? Date.now(),
    });
    toast(editing ? '账户已更新' : '账户已添加', 'success');
    onClose();
  };

  const remove = async () => {
    if (!editing) return;
    if (await confirm({ title: `删除「${editing.name}」？`, okText: '删除', danger: true })) {
      if (deleteAccount(editing.id)) {
        onClose();
        toast('已删除');
      }
    }
  };

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={editing ? '编辑账户' : '添加账户'}
      right={
        <button className="btn btn-primary btn-sm" onClick={save}>
          保存
        </button>
      }
    >
      <div className="form">
        <div className="form-preview" style={{ background: `linear-gradient(135deg, ${color}, ${color}bb)` }}>
          <Icon name={meta.icon} size={22} />
          <div>
            <div className="fp-name">{name || '账户名称'}</div>
            <div className="fp-bal num">{cur}{bal || '0.00'}</div>
          </div>
        </div>
        <label className="field">
          <span>名称</span>
          <input value={name} maxLength={16} placeholder="如：招商银行" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>{type === 'credit' ? '当前余额（欠款可点 ± 切负数）' : '当前余额（支持负数）'}</span>
          <div className="bal-sign-row">
            <button
              type="button"
              className="btn btn-ghost btn-sm bal-sign-btn"
              aria-label="切换正负号"
              onClick={() => {
                if (!bal) setBal('-');
                else if (bal.startsWith('-')) setBal(bal.slice(1));
                else setBal('-' + bal);
              }}
            >
              ±
            </button>
            <input
              value={bal}
              inputMode="decimal"
              placeholder="0.00"
              onChange={(e) => setBal(clampMoneyInput(e.target.value, true))}
            />
          </div>
        </label>
        <div className="field">
          <span>类型</span>
          <div className="chips">
            {ACCOUNT_TYPES.map((t) => (
              <button
                key={t.type}
                className={cls('pill', type === t.type && 'active')}
                onClick={() => {
                  setType(t.type);
                  if (!editing) setColor(t.color);
                  if (!name || ACCOUNT_TYPES.some((x) => x.label === name)) setName(t.label);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span>颜色</span>
          <div className="palette">
            {[...new Set([...ACCOUNT_TYPES.map((t) => t.color), ...PALETTE])].map((c) => (
              <button key={c} className={cls('swatch', color === c && 'active')} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        {editing && (
          <>
            <div className="field field-row">
              <span>隐藏账户（不在记账时显示）</span>
              <Switch on={archived} onChange={setArchived} />
            </div>
            <button className="btn btn-danger-soft block" onClick={remove}>
              删除账户
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function AccountDetail({ id }: { id: string }) {
  const data = useApp((s) => s.data);
  const cur = useApp((s) => s.settings.currency);
  const openEntry = useApp((s) => s.openEntry);
  const [editor, setEditor] = useState<Account | null>(null);
  const account = data.accounts.find((a) => a.id === id);
  const balances = useMemo(() => accountBalances(data), [data]);
  const txs = useMemo(() => data.transactions.filter((t) => t.accountId === id || t.toAccountId === id), [data.transactions, id]);
  const groups = useMemo(() => groupByDay(txs).slice(0, 60), [txs]);
  const t = totals(txs);

  if (!account) return <PageShell title="账户">{null}</PageShell>;

  return (
    <PageShell
      title={account.name}
      right={
        <button className="icon-btn" onClick={() => setEditor(account)} aria-label="编辑账户">
          <Pencil size={19} />
        </button>
      }
    >
      <section className="hero" style={{ background: `linear-gradient(135deg, ${account.color}, ${account.color}aa)` }}>
        <div className="hero-label">当前余额 · {accountTypeLabel(account.type)}</div>
        <div className="hero-amount num">
          <span>{cur}</span>
          {fmt(balances[id] ?? 0)}
        </div>
        <div className="hero-row">
          <div>
            <span>累计收入</span>
            <b className="num">{cur}{fmt(t.income)}</b>
          </div>
          <div>
            <span>累计支出</span>
            <b className="num">{cur}{fmt(t.expense)}</b>
          </div>
        </div>
      </section>
      {groups.length === 0 ? (
        <Empty text="该账户暂无流水" />
      ) : (
        groups.map((g) => (
          <section key={g.date} className="day card">
            <div className="day-head">
              <span>{dayLabel(g.date)}</span>
            </div>
            {g.items.map((x) => (
              <TxItem key={x.id} tx={x} onClick={() => openEntry({ tx: x })} />
            ))}
          </section>
        ))
      )}
      <AccountEditor value={editor} onClose={() => setEditor(null)} />
    </PageShell>
  );
}
