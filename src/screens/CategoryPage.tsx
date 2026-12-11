import { useEffect, useState } from 'react';
import { ArrowUp, Plus } from 'lucide-react';
import { useApp } from '../lib/store';
import { PageShell, Segmented } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { CatIcon, ICON_KEYS, Icon } from '../lib/icons';
import { PALETTE } from '../lib/defaults';
import type { CatType, Category } from '../lib/types';
import { cls, uid } from '../lib/utils';

type EditorReq = { cat: Category | 'new'; parentId?: string | null };

export function CategoryPage() {
  const categories = useApp((s) => s.data.categories);
  const txs = useApp((s) => s.data.transactions);
  const reorder = useApp((s) => s.reorderCategories);
  const [type, setType] = useState<CatType>('expense');
  const [editor, setEditor] = useState<EditorReq | null>(null);

  const parents = categories.filter((c) => c.type === type && !c.parentId).sort((a, b) => a.sort - b.sort);
  const subsOf = (pid: string) => categories.filter((c) => c.parentId === pid).sort((a, b) => a.sort - b.sort);

  const moveUp = (i: number) => {
    if (i === 0) return;
    const n = parents.slice();
    [n[i - 1], n[i]] = [n[i], n[i - 1]];
    reorder(n);
  };

  return (
    <PageShell
      title="分类管理"
      right={
        <button className="icon-btn" onClick={() => setEditor({ cat: 'new', parentId: null })} aria-label="新建分类">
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
        {parents.map((c, i) => {
          const kids = subsOf(c.id);
          const groupIds = new Set([c.id, ...kids.map((k) => k.id)]);
          const totalCount = txs.filter((t) => !!t.categoryId && groupIds.has(t.categoryId)).length;
          return (
            <div key={c.id} className="cat-group">
              <div className="cat-row" onClick={() => setEditor({ cat: c })}>
                <CatIcon icon={c.icon} color={c.color} size={38} />
                <span className="cat-row-name">{c.name}</span>
                <button
                  className="btn-inline-sub"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditor({ cat: 'new', parentId: c.id });
                  }}
                >
                  + 子分类
                </button>
                <span className="muted small">{totalCount} 笔</span>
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
              {kids.length > 0 && (
                <div className="sub-chips">
                  {kids.map((k) => (
                    <button key={k.id} className="sub-chip" onClick={() => setEditor({ cat: k })}>
                      <Icon name={k.icon} size={13} style={{ color: k.color }} />
                      <span>{k.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <CategoryEditor req={editor} type={type} onClose={() => setEditor(null)} />
    </PageShell>
  );
}

function CategoryEditor({ req, type, onClose }: { req: EditorReq | null; type: CatType; onClose: () => void }) {
  const categories = useApp((s) => s.data.categories);
  const { saveCategory, deleteCategory, toast, confirm } = useApp.getState();
  const editing = req && req.cat !== 'new' ? req.cat : null;
  const parentId = editing ? editing.parentId ?? null : req?.parentId ?? null;
  const parent = parentId ? categories.find((c) => c.id === parentId) : null;

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('more');
  const [color, setColor] = useState(PALETTE[0]);

  useEffect(() => {
    if (!req) return;
    setName(editing?.name ?? '');
    setIcon(editing?.icon ?? parent?.icon ?? 'sparkles');
    setColor(editing?.color ?? parent?.color ?? PALETTE[Math.floor(Math.random() * PALETTE.length)]);
  }, [req]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    if (!name.trim()) return toast('请输入分类名称', 'warn');
    const t = editing?.type ?? parent?.type ?? type;
    if (
      categories.some(
        (c) => c.type === t && (c.parentId ?? null) === parentId && c.name === name.trim() && c.id !== editing?.id,
      )
    ) {
      return toast('已存在同名分类', 'warn');
    }
    saveCategory({
      id: editing?.id ?? uid(),
      name: name.trim(),
      type: t,
      icon,
      color,
      parentId,
      sort: editing?.sort ?? categories.filter((c) => c.type === t && (c.parentId ?? null) === parentId).length,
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
      open={!!req}
      onClose={onClose}
      title={
        editing
          ? parent
            ? `编辑「${parent.name}」子分类`
            : '编辑分类'
          : parent
            ? `新建「${parent.name}」子分类`
            : `新建${type === 'expense' ? '支出' : '收入'}分类`
      }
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
