import type { Account, Category, DataSet, Transaction, TxType } from './types';
import { ACCOUNT_TYPES, PALETTE } from './defaults';
import { now, uid } from './utils';

const TYPE_LABEL: Record<TxType, string> = { expense: '支出', income: '收入', transfer: '转账' };

export function toJSON(data: DataSet) {
  return JSON.stringify({ app: 'lumen-ledger', version: 1, exportedAt: now(), data }, null, 2);
}

export function parseJSON(text: string): DataSet {
  const o = JSON.parse(text);
  const d = o?.data ?? o;
  const arr = (k: string) => (Array.isArray(d?.[k]) ? d[k] : []);
  const out: DataSet = {
    ledgers: arr('ledgers'),
    accounts: arr('accounts'),
    categories: arr('categories'),
    transactions: arr('transactions'),
    budgets: arr('budgets'),
    recurring: arr('recurring'),
  };
  if (!out.accounts.length && !out.transactions.length && !out.categories.length) {
    throw new Error('文件中没有可识别的账本数据');
  }
  return out;
}

const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function toCSV(data: DataSet) {
  const cat = new Map(data.categories.map((c) => [c.id, c.name]));
  const acc = new Map(data.accounts.map((a) => [a.id, a.name]));
  const rows = [['日期', '类型', '金额', '分类', '账户', '转入账户', '备注']];
  const sorted = [...data.transactions].sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const t of sorted) {
    rows.push([
      t.date,
      TYPE_LABEL[t.type],
      (t.amount / 100).toFixed(2),
      t.categoryId ? cat.get(t.categoryId) ?? '' : '',
      acc.get(t.accountId) ?? '',
      t.toAccountId ? acc.get(t.toAccountId) ?? '' : '',
      t.note || '',
    ]);
  }
  return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** 解析 CSV（与导出格式一致），自动创建缺失的分类与账户 */
export function parseCSV(text: string, data: DataSet) {
  const rows = csvRows(text);
  if (rows.length < 2) throw new Error('CSV 中没有数据行');
  const header = rows[0].map((h) => h.trim());
  const idx = (name: string) => header.indexOf(name);
  const iDate = idx('日期'), iType = idx('类型'), iAmt = idx('金额'), iCat = idx('分类'),
    iAcc = idx('账户'), iTo = idx('转入账户'), iNote = idx('备注');
  if (iDate < 0 || iAmt < 0) throw new Error('CSV 需包含「日期」和「金额」列');

  const cats = [...data.categories];
  const accs = [...data.accounts];
  const newCats: Category[] = [];
  const newAccs: Account[] = [];

  const findAcc = (name: string) => {
    name = name.trim() || '现金';
    let a = accs.find((x) => x.name === name);
    if (!a) {
      const meta = ACCOUNT_TYPES[ACCOUNT_TYPES.length - 1];
      a = { id: uid(), name, type: 'other', initBalance: 0, color: meta.color, icon: meta.icon, sort: accs.length, archived: 0, createdAt: Date.now() };
      accs.push(a); newAccs.push(a);
    }
    return a.id;
  };
  const findCat = (name: string, type: 'expense' | 'income') => {
    name = name.trim() || '其他';
    let c = cats.find((x) => x.name === name && x.type === type);
    if (!c) {
      c = { id: uid(), name, type, icon: 'more', color: PALETTE[cats.length % PALETTE.length], sort: cats.length };
      cats.push(c); newCats.push(c);
    }
    return c.id;
  };

  const txs: Transaction[] = [];
  rows.slice(1).forEach((r, n) => {
    const rawAmt = parseFloat((r[iAmt] || '').replace(/[,¥$\s]/g, ''));
    if (isNaN(rawAmt) || rawAmt === 0) return;
    const label = iType >= 0 ? r[iType]?.trim() : '';
    let type: TxType = label === '收入' ? 'income' : label === '转账' ? 'transfer' : 'expense';
    if (!label && rawAmt > 0 && iType < 0) type = 'expense';
    let date = (r[iDate] || '').trim().replace(/\//g, '-');
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(date)) date += ' 12:00';
    const m = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/);
    if (!m) return;
    date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')} ${m[4].padStart(2, '0')}:${m[5]}`;
    txs.push({
      id: uid(),
      type,
      amount: Math.round(Math.abs(rawAmt) * 100),
      categoryId: type === 'transfer' ? null : findCat(iCat >= 0 ? r[iCat] || '' : '', type),
      accountId: findAcc(iAcc >= 0 ? r[iAcc] || '' : ''),
      toAccountId: type === 'transfer' ? findAcc(iTo >= 0 ? r[iTo] || '' : '') : null,
      date,
      note: iNote >= 0 ? (r[iNote] || '').trim() : '',
      recurringId: null,
      createdAt: Date.now() + n,
    });
  });
  if (!txs.length) throw new Error('没有解析到有效的记录');
  return { txs, newCats, newAccs };
}
