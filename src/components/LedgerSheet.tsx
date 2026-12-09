import { useEffect, useState } from 'react';
import { BookOpen, Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { Sheet } from './Sheet';
import { Switch } from './ui';
import { useApp } from '../lib/store';
import { PALETTE } from '../lib/defaults';
import { CatIcon, ICON_KEYS, Icon } from '../lib/icons';
import type { Ledger } from '../lib/types';
import { cls, fmt, haptic, uid } from '../lib/utils';

export function LedgerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useApp((s) => s.data);
  const curId = useApp((s) => s.settings.currentLedgerId || 'default');
  const cur = useApp((s) => s.settings.currency);
  const { switchLedger, saveLedger, deleteLedger, toast, confirm } = useApp.getState();

  const [editing, setEditing] = useState<Ledger | 'new' | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const ledgers = [...data.ledgers]
    .filter((l) => showArchived || !l.archived || l.id === curId)
    .sort((a, b) => a.sort - b.sort);
  const archivedCount = data.ledgers.filter((l) => l.archived && l.id !== curId).length;

  const ledgerStats = (id: string) => {
    let count = 0;
    let expense = 0;
    for (const t of data.transactions) {
      if ((t.ledgerId || 'default') !== id) continue;
      count++;
      if (t.type === 'expense') expense += t.amount;
    }
    return { count, expense };
  };

  const duplicate = (l: Ledger) => {
    haptic();
    const copy: Ledger = {
      ...l,
      id: uid(),
      name: `${l.name} 副本`,
      sort: data.ledgers.length,
      archived: 0,
      createdAt: Date.now(),
    };
    saveLedger(copy);
    toast('已复制账本', 'success');
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="切换账本"
      right={
        <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
          <Plus size={15} /> 新建
        </button>
      }
    >
      <div className="ledger-list">
        {ledgers.map((l) => {
          const st = ledgerStats(l.id);
          const active = l.id === curId;
          return (
            <div
              key={l.id}
              className={cls('ledger-item card', active && 'active', !!l.archived && 'archived')}
              onClick={() => {
                haptic();
                switchLedger(l.id);
                onClose();
              }}
            >
              <CatIcon icon={l.icon || 'wallet'} color={l.color || '#2563EB'} size={42} />
              <div className="ledger-main">
                <div className="ledger-name">
                  {l.name}
                  {active && <span className="tag">当前</span>}
                  {!!l.archived && <span className="tag">已归档</span>}
                </div>
                <div className="ledger-sub num">
                  {st.count} 笔 · 支出 {cur}
                  {fmt(st.expense)}
                </div>
              </div>
              <div className="ledger-ops" onClick={(e) => e.stopPropagation()}>
                <button className="icon-btn sm" onClick={() => duplicate(l)} aria-label="复制账本">
                  <Copy size={15} />
                </button>
                <button className="icon-btn sm" onClick={() => setEditing(l)} aria-label="编辑账本">
                  <Pencil size={15} />
                </button>
              </div>
              {active && <Check size={18} className="accent" />}
            </div>
          );
        })}
      </div>

      {archivedCount > 0 && (
        <button className="btn btn-ghost block" style={{ marginTop: 12 }} onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? '收起已归档账本' : `显示 ${archivedCount} 个已归档账本`}
        </button>
      )}

      <LedgerEditor
        value={editing}
        onClose={() => setEditing(null)}
        onDelete={async (l) => {
          if (await confirm({ title: `删除账本「${l.name}」？`, okText: '删除', danger: true })) {
            if (deleteLedger(l.id)) {
              setEditing(null);
              toast('已删除');
            }
          }
        }}
      />
    </Sheet>
  );
}

function LedgerEditor({
  value,
  onClose,
  onDelete,
}: {
  value: Ledger | 'new' | null;
  onClose: () => void;
  onDelete: (l: Ledger) => void;
}) {
  const ledgers = useApp((s) => s.data.ledgers);
  const { saveLedger, switchLedger, toast } = useApp.getState();
  const editing = value && value !== 'new' ? value : null;

  const [name, setName] = useState('');
  const [color, setColor] = useState('#2563EB');
  const [icon, setIcon] = useState('wallet');
  const [archived, setArchived] = useState(false);

  useEffect(() => {
    if (!value) return;
    setName(editing?.name ?? '');
    setColor(editing?.color ?? PALETTE[Math.floor(Math.random() * PALETTE.length)]);
    setIcon(editing?.icon ?? 'wallet');
    setArchived(!!editing?.archived);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const presets = ['日常账本', '旅行账本', '家庭账本', '装修账本', '生意账本'];

  const save = () => {
    if (!name.trim()) return toast('请输入账本名称', 'warn');
    const id = editing?.id ?? uid();
    saveLedger({
      id,
      name: name.trim(),
      icon,
      color,
      sort: editing?.sort ?? ledgers.length,
      archived: archived ? 1 : 0,
      createdAt: editing?.createdAt ?? Date.now(),
    });
    if (!editing) switchLedger(id);
    toast(editing ? '账本已更新' : '账本已创建', 'success');
    onClose();
  };

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={editing ? '编辑账本' : '新建账本'}
      right={
        <button className="btn btn-primary btn-sm" onClick={save}>
          保存
        </button>
      }
    >
      <div className="form">
        <div className="cat-preview">
          <CatIcon icon={icon} color={color} size={56} />
          <input value={name} maxLength={12} placeholder="账本名称" onChange={(e) => setName(e.target.value)} />
        </div>
        {!editing && (
          <div className="chips">
            {presets.map((p) => (
              <button key={p} className={cls('pill', name === p && 'active')} onClick={() => setName(p)}>
                {p}
              </button>
            ))}
          </div>
        )}
        <div className="field">
          <span>颜色</span>
          <div className="palette">
            {PALETTE.map((c) => (
              <button key={c} className={cls('swatch', color === c && 'active')} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        <div className="field">
          <span>图标</span>
          <div className="icon-grid">
            {ICON_KEYS.slice(0, 21).map((k) => (
              <button
                key={k}
                className={cls('icon-cell', icon === k && 'active')}
                style={icon === k ? { background: color, color: '#fff' } : undefined}
                onClick={() => setIcon(k)}
              >
                <Icon name={k} size={20} />
              </button>
            ))}
          </div>
        </div>
        {editing && editing.id !== 'default' && (
          <>
            <div className="field field-row">
              <span>归档账本</span>
              <Switch on={archived} onChange={setArchived} />
            </div>
            <button className="btn btn-danger-soft block" onClick={() => onDelete(editing)}>
              <Trash2 size={16} /> 删除账本
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function LedgerBadge({ onClick }: { onClick: () => void }) {
  const ledgers = useApp((s) => s.data.ledgers);
  const curId = useApp((s) => s.settings.currentLedgerId || 'default');
  const cur = ledgers.find((l) => l.id === curId) ?? ledgers[0];
  return (
    <button className="ledger-pill glass" onClick={onClick} aria-label="切换账本">
      <BookOpen size={14} />
      <span>{cur?.name ?? '默认账本'}</span>
    </button>
  );
}
