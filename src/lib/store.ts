import { create } from 'zustand';
import dayjs from 'dayjs';
import type { Account, Budget, Category, DataSet, Ledger, Recurring, Settings, Transaction } from './types';
import { createStorage, type Storage, type Table } from './db';
import { DEFAULT_SETTINGS, defaultAccounts, defaultCategories, defaultLedgers } from './defaults';
import { runRecurring } from './recurring';
import { budgetStatus } from './stats';
import { fmt, today } from './utils';
import { cloudDownload, cloudUpload, loadSession, mergeDataSets, saveSession, type CloudSession } from './cloud';

export type Tab = 'home' | 'stats' | 'assets' | 'me';
export type RouteName = 'budget' | 'recurring' | 'categories' | 'security' | 'data' | 'appearance' | 'account';
export interface Route {
  key: number;
  name: RouteName;
  params?: Record<string, string>;
}
export interface Toast {
  id: number;
  msg: string;
  kind: 'info' | 'success' | 'warn' | 'error';
}
export interface ConfirmReq {
  title: string;
  message?: string;
  okText?: string;
  danger?: boolean;
  resolve: (v: boolean) => void;
}
export interface EntryReq {
  key?: number;
  tx?: Transaction | null;
  preset?: Partial<Transaction>;
}

const EMPTY: DataSet = { ledgers: [], accounts: [], categories: [], transactions: [], budgets: [], recurring: [] };
let storage: Storage | null = null;
let routeKey = 1;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let syncTimer: ReturnType<typeof setTimeout> | undefined;

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i < 0) return [...list, item];
  const n = list.slice();
  n[i] = item;
  return n;
}

interface AppState {
  ready: boolean;
  error: string;
  data: DataSet;
  settings: Settings;
  tab: Tab;
  stack: Route[];
  entry: EntryReq | null;
  toastMsg: Toast | null;
  confirmReq: ConfirmReq | null;
  locked: boolean;
  cloudSession: CloudSession | null;
  syncing: boolean;
  lastSyncAt: string;

  init(): Promise<void>;
  setTab(t: Tab): void;
  push(name: RouteName, params?: Record<string, string>): void;
  pop(): void;
  openEntry(req?: EntryReq): void;
  closeEntry(): void;
  toast(msg: string, kind?: Toast['kind']): void;
  confirm(opts: Omit<ConfirmReq, 'resolve'>): Promise<boolean>;
  setLocked(v: boolean): void;
  setCloudSession(s: CloudSession | null): void;
  syncNow(mode: 'upload' | 'download' | 'merge'): Promise<void>;
  flushSync(): Promise<void>;

  saveLedger(l: Ledger): void;
  deleteLedger(id: string): boolean;
  switchLedger(id: string): void;
  saveTx(tx: Transaction): void;
  deleteTx(id: string): void;
  saveAccount(a: Account): void;
  deleteAccount(id: string): boolean;
  saveCategory(c: Category): void;
  deleteCategory(id: string): boolean;
  reorderCategories(list: Category[]): void;
  saveBudget(b: Budget): void;
  deleteBudget(id: string): void;
  saveRecurring(r: Recurring): void;
  deleteRecurring(id: string): void;
  updateSettings(p: Partial<Settings>): void;
  replaceAll(data: DataSet): Promise<void>;
  appendData(p: Partial<DataSet>): Promise<void>;
}

export const useApp = create<AppState>((set, get) => {
  const write = (p: Promise<void> | undefined) =>
    p?.catch((e) => {
      console.error(e);
      get().toast('保存失败：' + String(e?.message ?? e), 'error');
    });
  const DIRTY_KEY = 'lumen.cloud.dirty';
  const markDirty = () => {
    try {
      localStorage.setItem(DIRTY_KEY, '1');
    } catch {
      // ignore
    }
  };
  const clearDirty = () => {
    try {
      localStorage.removeItem(DIRTY_KEY);
    } catch {
      // ignore
    }
  };
  const isDirty = () => {
    try {
      return localStorage.getItem(DIRTY_KEY) === '1';
    } catch {
      return false;
    }
  };

  const scheduleSync = () => {
    const s = get().cloudSession;
    if (!s) return;
    markDirty();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      get()
        .syncNow('upload')
        .then(clearDirty)
        .catch(() => {
          // 保留 dirty 标记，待网络恢复或下次切后台/启动时自动补传
        });
    }, 400);
  };
  const put = (t: Table, row: object) => {
    write(storage?.put(t, row));
    scheduleSync();
  };
  const del = (t: Table, id: string) => {
    write(storage?.remove(t, id));
    scheduleSync();
  };
  const patch = (fn: (d: DataSet) => Partial<DataSet>) => set((s) => ({ data: { ...s.data, ...fn(s.data) } }));

  const budgetAlert = (tx: Transaction) => {
    const d = get().data;
    if (tx.type !== 'expense' || !d.budgets.length) return;
    const ym = tx.date.slice(0, 7);
    if (ym !== dayjs().format('YYYY-MM')) return;
    const st = budgetStatus(d, ym, tx.ledgerId || 'default');
    const cur = get().settings.currency;
    const lines = [st.cats.find((c) => c.categoryId === tx.categoryId), st.total];
    for (const l of lines) {
      if (!l || l.amount <= 0) continue;
      const name = l.categoryId ? `「${d.categories.find((c) => c.id === l.categoryId)?.name ?? ''}」预算` : '本月总预算';
      if (l.spent > l.amount) return get().toast(`${name}已超支 ${cur}${fmt(l.spent - l.amount)}`, 'warn');
      if (l.spent >= l.amount * 0.8) return get().toast(`${name}已使用 ${Math.round((l.spent / l.amount) * 100)}%`, 'warn');
    }
  };

  return {
    ready: false,
    error: '',
    data: EMPTY,
    settings: DEFAULT_SETTINGS,
    tab: 'home',
    stack: [],
    entry: null,
    toastMsg: null,
    confirmReq: null,
    locked: false,
    cloudSession: loadSession(),
    syncing: false,
    lastSyncAt: localStorage.getItem('lumen.cloud.lastSync') || '',

    async init() {
      try {
        storage = await createStorage();
        const { data, settings: raw } = await storage.loadAll();
        if (!data.ledgers) data.ledgers = [];
        if (raw.seeded !== '1') {
          if (!data.categories.length) {
            data.categories = defaultCategories();
            await storage.putMany('categories', data.categories);
          }
          if (!data.accounts.length) {
            data.accounts = defaultAccounts();
            await storage.putMany('accounts', data.accounts);
          }
          await storage.setSetting('seeded', '1');
        }
        // 为老用户自动补齐默认账本与默认二级分类
        if (!data.ledgers.length) {
          data.ledgers = defaultLedgers();
          await storage.putMany('ledgers', data.ledgers);
        }
        if (raw.subSeeded !== '1') {
          const hasSubs = data.categories.some((c) => !!c.parentId);
          if (!hasSubs) {
            const defs = defaultCategories().filter((c) => !!c.parentId && data.categories.some((e) => e.id === c.parentId));
            if (defs.length) {
              data.categories.push(...defs);
              await storage.putMany('categories', defs);
            }
          }
          await storage.setSetting('subSeeded', '1');
        }
        const settings: Settings = { ...DEFAULT_SETTINGS };
        for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
          if (raw[k] != null) {
            try {
              (settings as unknown as Record<string, unknown>)[k] = JSON.parse(raw[k]);
            } catch {
              /* ignore */
            }
          }
        }
        const { txs, updated } = runRecurring(data.recurring, today(), new Set(data.accounts.map((a) => a.id)));
        if (txs.length) {
          await storage.putMany('transactions', txs);
          await storage.putMany('recurring', updated);
          data.transactions.push(...txs);
          data.recurring = data.recurring.map((r) => updated.find((u) => u.id === r.id) ?? r);
        }
        set({ ready: true, data, settings, locked: settings.lockEnabled && !!settings.patternHash });
        if (txs.length) setTimeout(() => get().toast(`已自动记录 ${txs.length} 笔周期账单`, 'success'), 600);
        // 已登录时：若有未上传的本地脏数据则优先补传，否则静默双向合并确保多端一致
        if (get().cloudSession) {
          if (isDirty() || txs.length > 0) {
            get().flushSync().catch(() => {});
          } else {
            get().syncNow('merge').catch(() => {});
          }
        }
      } catch (e) {
        console.error(e);
        set({ error: String((e as Error)?.message ?? e) });
      }
    },

    setTab: (tab) => set({ tab }),
    push: (name, params) => set((s) => ({ stack: [...s.stack, { key: routeKey++, name, params }] })),
    pop: () => set((s) => ({ stack: s.stack.slice(0, -1) })),
    openEntry: (req = {}) => set({ entry: { ...req, key: Date.now() } }),
    closeEntry: () => set({ entry: null }),
    toast(msg, kind = 'info') {
      clearTimeout(toastTimer);
      set({ toastMsg: { id: Date.now(), msg, kind } });
      toastTimer = setTimeout(() => set({ toastMsg: null }), 2600);
    },
    confirm: (opts) =>
      new Promise<boolean>((resolve) =>
        set({
          confirmReq: {
            ...opts,
            resolve: (v) => {
              set({ confirmReq: null });
              resolve(v);
            },
          },
        }),
      ),
    setLocked: (locked) => set({ locked }),
    setCloudSession(cloudSession) {
      saveSession(cloudSession);
      set({ cloudSession });
      if (!cloudSession) {
        localStorage.removeItem('lumen.cloud.lastSync');
        set({ lastSyncAt: '' });
      }
    },
    async syncNow(mode) {
      const s = get().cloudSession;
      if (!s) throw new Error('请先登录账号');
      const curProfile = () => ({
        nickname: get().settings.nickname,
        avatar: get().settings.avatar,
        templates: get().settings.templates,
      });
      set({ syncing: true });
      try {
        if (mode === 'upload') {
          const res = await cloudUpload(s, get().data, curProfile());
          clearDirty();
          localStorage.setItem('lumen.cloud.lastSync', res.updatedAt);
          set({ cloudSession: res.session, lastSyncAt: res.updatedAt });
        } else {
          const res = await cloudDownload(s);
          set({ cloudSession: res.session });
          if (!res.payload) {
            if (mode === 'merge') {
              const up = await cloudUpload(res.session, get().data, curProfile());
              localStorage.setItem('lumen.cloud.lastSync', up.updatedAt);
              set({ cloudSession: up.session, lastSyncAt: up.updatedAt });
            }
            return;
          }
          const nextData = mode === 'merge' ? mergeDataSets(get().data, res.payload) : res.payload;
          await storage?.replaceAll(nextData);
          set({ data: nextData });
          if (res.profile) {
            const cur = get().settings;
            const nextNick =
              mode === 'download' || cur.nickname === DEFAULT_SETTINGS.nickname
                ? res.profile.nickname || cur.nickname
                : cur.nickname;
            const nextAvatar =
              mode === 'download' || cur.avatar === DEFAULT_SETTINGS.avatar
                ? res.profile.avatar || cur.avatar
                : cur.avatar;
            const nextTemplates =
              mode === 'download' || !cur.templates?.length
                ? res.profile.templates || cur.templates || []
                : cur.templates;
            if (nextNick !== cur.nickname || nextAvatar !== cur.avatar || nextTemplates !== cur.templates) {
              set((st) => ({
                settings: { ...st.settings, nickname: nextNick, avatar: nextAvatar, templates: nextTemplates },
              }));
              write(storage?.setSetting('nickname', JSON.stringify(nextNick)));
              write(storage?.setSetting('avatar', JSON.stringify(nextAvatar)));
              write(storage?.setSetting('templates', JSON.stringify(nextTemplates)));
            }
          }
          if (mode === 'merge') {
            const up = await cloudUpload(res.session, nextData, curProfile());
            localStorage.setItem('lumen.cloud.lastSync', up.updatedAt);
            set({ cloudSession: up.session, lastSyncAt: up.updatedAt });
          } else {
            const ts = res.updatedAt || new Date().toISOString();
            localStorage.setItem('lumen.cloud.lastSync', ts);
            set({ lastSyncAt: ts });
          }
        }
      } finally {
        set({ syncing: false });
      }
    },
    async flushSync() {
      const s = get().cloudSession;
      if (!s) return;
      if (!syncTimer && !isDirty()) return;
      clearTimeout(syncTimer);
      syncTimer = undefined;
      await get().syncNow('upload');
      clearDirty();
    },

    saveLedger(l) {
      patch((d) => ({ ledgers: upsert(d.ledgers, l) }));
      put('ledgers', l);
    },
    deleteLedger(id) {
      if (id === 'default' || get().data.ledgers.length <= 1) {
        get().toast('默认账本不可删除', 'warn');
        return false;
      }
      const used = get().data.transactions.some((t) => (t.ledgerId || 'default') === id);
      if (used) {
        get().toast('该账本下已有账单，可选择「归档」', 'warn');
        return false;
      }
      patch((d) => ({ ledgers: d.ledgers.filter((l) => l.id !== id) }));
      del('ledgers', id);
      if (get().settings.currentLedgerId === id) get().switchLedger('default');
      return true;
    },
    switchLedger(id) {
      get().updateSettings({ currentLedgerId: id });
    },
    saveTx(tx) {
      patch((d) => ({ transactions: upsert(d.transactions, tx) }));
      put('transactions', tx);
      budgetAlert(tx);
    },
    deleteTx(id) {
      patch((d) => ({ transactions: d.transactions.filter((t) => t.id !== id) }));
      del('transactions', id);
    },
    saveAccount(a) {
      patch((d) => ({ accounts: upsert(d.accounts, a) }));
      put('accounts', a);
    },
    deleteAccount(id) {
      const used = get().data.transactions.some((t) => t.accountId === id || t.toAccountId === id);
      if (used) {
        get().toast('该账户已有流水记录，可选择「隐藏账户」', 'warn');
        return false;
      }
      patch((d) => ({ accounts: d.accounts.filter((a) => a.id !== id) }));
      del('accounts', id);
      return true;
    },
    saveCategory(c) {
      patch((d) => ({ categories: upsert(d.categories, c) }));
      put('categories', c);
    },
    deleteCategory(id) {
      const n = get().data.transactions.filter((t) => t.categoryId === id).length;
      const hasKids = get().data.categories.some((c) => c.parentId === id);
      if (n || hasKids) {
        get().toast(hasKids ? '请先删除该分类下的子分类' : `该分类下有 ${n} 笔记录，无法删除`, 'warn');
        return false;
      }
      patch((d) => ({
        categories: d.categories.filter((c) => c.id !== id),
        budgets: d.budgets.filter((b) => b.categoryId !== id),
      }));
      get().data.budgets.filter((b) => b.categoryId === id).forEach((b) => del('budgets', b.id));
      del('categories', id);
      return true;
    },
    reorderCategories(list) {
      const sorted = list.map((c, i) => ({ ...c, sort: i }));
      patch((d) => ({ categories: d.categories.map((c) => sorted.find((x) => x.id === c.id) ?? c) }));
      write(storage?.putMany('categories', sorted));
    },
    saveBudget(b) {
      patch((d) => ({ budgets: upsert(d.budgets, b) }));
      put('budgets', b);
    },
    deleteBudget(id) {
      patch((d) => ({ budgets: d.budgets.filter((b) => b.id !== id) }));
      del('budgets', id);
    },
    saveRecurring(r) {
      // 保存后立即补记已到期的部分
      const { txs, updated } = runRecurring([r], today(), new Set(get().data.accounts.map((a) => a.id)));
      const rule = updated[0] ?? r;
      patch((d) => ({ recurring: upsert(d.recurring, rule), transactions: [...d.transactions, ...txs] }));
      put('recurring', rule);
      if (txs.length) {
        write(storage?.putMany('transactions', txs));
        get().toast(`已补记 ${txs.length} 笔到期账单`, 'success');
      }
    },
    deleteRecurring(id) {
      patch((d) => ({ recurring: d.recurring.filter((r) => r.id !== id) }));
      del('recurring', id);
    },
    updateSettings(p) {
      set((s) => ({ settings: { ...s.settings, ...p } }));
      for (const [k, v] of Object.entries(p)) write(storage?.setSetting(k, JSON.stringify(v)));
      if ('nickname' in p || 'avatar' in p || 'templates' in p) scheduleSync();
    },
    async replaceAll(data) {
      await storage?.replaceAll(data);
      set({ data });
      scheduleSync();
    },
    async appendData(p) {
      for (const t of Object.keys(p) as Table[]) {
        const rows = p[t] as { id: string }[] | undefined;
        if (rows?.length) await storage?.putMany(t, rows);
      }
      patch((d) => {
        const out: Partial<DataSet> = {};
        for (const t of Object.keys(p) as Table[]) {
          const rows = (p[t] ?? []) as { id: string }[];
          let list = d[t] as { id: string }[];
          for (const r of rows) list = upsert(list, r);
          (out as Record<string, unknown>)[t] = list;
        }
        return out;
      });
      scheduleSync();
    },
  };
});

/** 常用派生数据 */
export const useCurrency = () => useApp((s) => s.settings.currency);
