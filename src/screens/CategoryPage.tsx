import { useEffect, useState } from 'react';
import { ArrowUp, Plus } from 'lucide-react';
import { useApp } from '../lib/store';
import { PageShell, Segmented } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { CatIcon, ICON_KEYS, Icon } from '../lib/icons';
import { PALETTE } from '../lib/defaults';
import type { CatType, Category } from '../lib/types';
import { cls, uid } from '../lib/utils';

export function CategoryPage() {
  const categories = useApp((s) => s.data.categories);
  const txs = useApp((s) => s.data.transactions);
  const reorder = useApp((s) => s.reorderCategories);
  const [type, setType] = useState<CatType>('expense');
  const [editor, setEditor] = useState<Category | 'new' | null>(null);
  const list = categories.filter((c) => c.type === type).sort((a, b) => a.sort - b.sort);

  const moveUp = (i: number) => {
    if (i === 0) return;
    const n = list.slice();
    [n[i - 1], n[i]] = [n[i], n[i - 1]];
    reorder(n);
  };

  return (
    <PageShell
      title="分类管理"
      right={
        <button className="icon-btn" onClick={() => setEditor('new')} aria-label="新建分类">
          <Plus size={22} />
        </button>
      }
    >
      <Segmented
        value={type}
        options={[
          { value: 'expense', label: '支出分类' },
          { value: 'income', label: '收入分类' },
        ]}
        onChange={setType}
      />
      <div className="card" style={{ marginTop: 14 }}>
        {list.map((c, i) => (
          <div key={c.id} className="cat-row" onClick={() => setEditor(c)}>
            <CatIcon icon={c.icon} color={c.color} size={38} />
            <span className="cat-row-name">{c.name}</span>
            <span className="muted small">{txs.filter((t) => t.categoryId === c.id).length} 笔</span>
            <button
              className="icon-btn sm"
              disabled={i === 0}
              onClick={(e) => {
                e.stopPropagation();
                moveUp(i);
              }}
              aria-label="上移"
            >
              <ArrowUp size={16} />
            </button>
          </div>
        ))}
      </div>
      <CategoryEditor value={editor} type={type} onClose={() => setEditor(null)} />
    </PageShell>
  );
}

function CategoryEditor({ value, type, onClose }: { value: Category | 'new' | null; type: CatType; onClose: () => void }) {
  const categories = useApp((s) => s.data.categories);
  const { saveCategory, deleteCategory, toast, confirm } = useApp.getState();
  const editing = value && value !== 'new' ? value : null;
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('more');
  const [color, setColor] = useState(PALETTE[0]);

  useEffect(() => {
    if (!value) return;
    setName(editing?.name ?? '');
    setIcon(editing?.icon ?? 'sparkles');
    setColor(editing?.color ?? PALETTE[Math.floor(Math.random() * PALETTE.length)]);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    if (!name.trim()) return toast('请输入分类名称', 'warn');
    const t = editing?.type ?? type;
    if (categories.some((c) => c.type === t && c.name === name.trim() && c.id !== editing?.id)) return toast('已存在同名分类', 'warn');
    saveCategory({
      id: editing?.id ?? uid(),
      name: name.trim(),
      type: t,
      icon,
      color,
      sort: editing?.sort ?? categories.filter((c) => c.type === t).length,
    });
    toast('分类已保存', 'success');
    onClose();
  };

  const remove = async () => {
    if (!editing) return;
    if (await confirm({ title: `删除分类「${editing.name}」？`, okText: '删除', danger: true })) {
      if (deleteCategory(editing.id)) onClose();
    }
  };

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={editing ? '编辑分类' : `新建${type === 'expense' ? '支出' : '收入'}分类`}
      right={
        <button className="btn btn-primary btn-sm" onClick={save}>
          保存
        </button>
      }
    >
      <div className="form">
        <div className="cat-preview">
          <CatIcon icon={icon} color={color} size={60} />
          <input value={name} maxLength={8} placeholder="分类名称" onChange={(e) => setName(e.target.value)} />
        </div>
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
            {ICON_KEYS.map((k) => (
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
        {editing && (
          <button className="btn btn-danger-soft block" onClick={remove}>
            删除分类
          </button>
        )}
      </div>
    </Sheet>
  );
}
