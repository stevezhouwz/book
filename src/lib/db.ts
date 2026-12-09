import type { DataSet } from './types';
import { isTauri } from './platform';

export type Table = keyof DataSet;

export interface Storage {
  loadAll(): Promise<{ data: DataSet; settings: Record<string, string> }>;
  put(table: Table, row: object): Promise<void>;
  putMany(table: Table, rows: object[]): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  setSetting(key: string, value: string): Promise<void>;
  replaceAll(data: DataSet): Promise<void>;
}

const COLUMNS: Record<Table, string[]> = {
  ledgers: ['id', 'name', 'icon', 'color', 'sort', 'archived', 'createdAt'],
  accounts: ['id', 'name', 'type', 'initBalance', 'color', 'icon', 'sort', 'archived', 'createdAt'],
  categories: ['id', 'name', 'type', 'icon', 'color', 'sort', 'parentId'],
  transactions: ['id', 'type', 'amount', 'categoryId', 'accountId', 'toAccountId', 'ledgerId', 'date', 'note', 'recurringId', 'createdAt'],
  budgets: ['id', 'categoryId', 'amount'],
  recurring: ['id', 'type', 'amount', 'categoryId', 'accountId', 'toAccountId', 'note', 'frequency', 'nextDate', 'endDate', 'enabled', 'createdAt'],
};
const TABLES = Object.keys(COLUMNS) as Table[];

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ledgers (id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT, color TEXT, sort INTEGER DEFAULT 0, archived INTEGER DEFAULT 0, createdAt INTEGER)`,
  `CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, initBalance INTEGER NOT NULL DEFAULT 0, color TEXT, icon TEXT, sort INTEGER DEFAULT 0, archived INTEGER DEFAULT 0, createdAt INTEGER)`,
  `CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, icon TEXT, color TEXT, sort INTEGER DEFAULT 0, parentId TEXT)`,
  `CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, type TEXT NOT NULL, amount INTEGER NOT NULL, categoryId TEXT, accountId TEXT NOT NULL, toAccountId TEXT, ledgerId TEXT, date TEXT NOT NULL, note TEXT DEFAULT '', recurringId TEXT, createdAt INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date)`,
  `CREATE TABLE IF NOT EXISTS budgets (id TEXT PRIMARY KEY, categoryId TEXT, amount INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS recurring (id TEXT PRIMARY KEY, type TEXT NOT NULL, amount INTEGER NOT NULL, categoryId TEXT, accountId TEXT NOT NULL, toAccountId TEXT, note TEXT DEFAULT '', frequency TEXT NOT NULL, nextDate TEXT NOT NULL, endDate TEXT, enabled INTEGER DEFAULT 1, createdAt INTEGER)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
];

const emptyData = (): DataSet => ({ ledgers: [], accounts: [], categories: [], transactions: [], budgets: [], recurring: [] });

/** Tauri 环境：SQLite（tauri-plugin-sql） */
class SqliteStorage implements Storage {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private db: any) {}

  static async create() {
    const { default: Database } = await import('@tauri-apps/plugin-sql');
    const db = await Database.load('sqlite:ledger.db');
    for (const sql of SCHEMA) await db.execute(sql);
    await db.execute('ALTER TABLE categories ADD COLUMN parentId TEXT').catch(() => {});
    await db.execute('ALTER TABLE transactions ADD COLUMN ledgerId TEXT').catch(() => {});
    return new SqliteStorage(db);
  }

  async loadAll() {
    const data = emptyData();
    for (const t of TABLES) {
      data[t] = (await this.db.select(`SELECT * FROM ${t}`)) as never;
    }
    const rows = (await this.db.select('SELECT key, value FROM settings')) as { key: string; value: string }[];
    const settings: Record<string, string> = {};
    rows.forEach((r) => (settings[r.key] = r.value));
    return { data, settings };
  }

  async put(table: Table, row: object) {
    await this.putMany(table, [row]);
  }

  async putMany(table: Table, rows: object[]) {
    const cols = COLUMNS[table];
    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      const values: unknown[] = [];
      const groups = chunk.map((r) => {
        const ph = cols.map((c) => {
          const v = (r as Record<string, unknown>)[c];
          values.push(v === undefined ? null : v);
          return `$${values.length}`;
        });
        return `(${ph.join(',')})`;
      });
      await this.db.execute(`INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES ${groups.join(',')}`, values);
    }
  }

  async remove(table: Table, id: string) {
    await this.db.execute(`DELETE FROM ${table} WHERE id = $1`, [id]);
  }

  async setSetting(key: string, value: string) {
    await this.db.execute('INSERT OR REPLACE INTO settings (key, value) VALUES ($1, $2)', [key, value]);
  }

  async replaceAll(data: DataSet) {
    for (const t of TABLES) {
      await this.db.execute(`DELETE FROM ${t}`);
      if (data[t]?.length) await this.putMany(t, data[t]);
    }
  }
}

/** 浏览器预览环境：localStorage */
class WebStorage implements Storage {
  private key = 'lumen-ledger-v1';
  private state: { data: DataSet; settings: Record<string, string> };

  constructor() {
    try {
      const raw = localStorage.getItem(this.key);
      const parsed = raw ? JSON.parse(raw) : null;
      this.state = {
        data: { ...emptyData(), ...(parsed?.data ?? {}) },
        settings: parsed?.settings ?? {},
      };
    } catch {
      this.state = { data: emptyData(), settings: {} };
    }
  }

  private flush() {
    localStorage.setItem(this.key, JSON.stringify(this.state));
  }

  async loadAll() {
    return JSON.parse(JSON.stringify(this.state));
  }

  async put(table: Table, row: object) {
    await this.putMany(table, [row]);
  }

  async putMany(table: Table, rows: object[]) {
    const list = (this.state.data[table] ??= []) as { id: string }[];
    for (const r of rows as { id: string }[]) {
      const i = list.findIndex((x) => x.id === r.id);
      if (i >= 0) list[i] = { ...r };
      else list.push({ ...r });
    }
    this.flush();
  }

  async remove(table: Table, id: string) {
    const list = (this.state.data[table] ??= []) as { id: string }[];
    this.state.data[table] = list.filter((x) => x.id !== id) as never;
    this.flush();
  }

  async setSetting(key: string, value: string) {
    this.state.settings[key] = value;
    this.flush();
  }

  async replaceAll(data: DataSet) {
    this.state.data = JSON.parse(JSON.stringify(data));
    this.flush();
  }
}

export async function createStorage(): Promise<Storage> {
  if (isTauri()) return SqliteStorage.create();
  return new WebStorage();
}
