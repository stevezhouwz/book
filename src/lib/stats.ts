import type { DataSet, Transaction } from './types';

/** 计算单笔支出的净支出金额（扣除已退款部分；负数支出原样保留用于冲销） */
export function netExpense(t: Transaction): number {
  if (t.amount < 0) return t.amount;
  return Math.max(0, t.amount - (t.refundAmount ?? 0));
}

export function totals(txs: Transaction[]) {
  let expense = 0;
  let income = 0;
  for (const t of txs) {
    if (t.type === 'expense') expense += netExpense(t);
    else if (t.type === 'income') income += t.amount;
  }
  return { expense, income, balance: income - expense };
}

export function accountBalances(data: DataSet): Record<string, number> {
  const m: Record<string, number> = {};
  data.accounts.forEach((a) => (m[a.id] = a.initBalance));
  const add = (id: string | null, v: number) => {
    if (id) m[id] = (m[id] ?? 0) + v;
  };
  for (const t of data.transactions) {
    if (t.type === 'expense') add(t.accountId, -netExpense(t));
    else if (t.type === 'income') add(t.accountId, t.amount);
    else {
      add(t.accountId, -t.amount);
      add(t.toAccountId, t.amount);
    }
  }
  return m;
}

export interface DayGroup {
  date: string;
  items: Transaction[];
  expense: number;
  income: number;
}

export function groupByDay(txs: Transaction[]): DayGroup[] {
  const sorted = [...txs].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
  const groups: DayGroup[] = [];
  for (const t of sorted) {
    const d = t.date.slice(0, 10);
    let g = groups[groups.length - 1];
    if (!g || g.date !== d) {
      g = { date: d, items: [], expense: 0, income: 0 };
      groups.push(g);
    }
    g.items.push(t);
    if (t.type === 'expense') g.expense += netExpense(t);
    else if (t.type === 'income') g.income += t.amount;
  }
  return groups;
}

export interface BudgetLine {
  id: string;
  categoryId: string | null;
  amount: number;
  spent: number;
}

export function budgetStatus(data: DataSet, ym: string, ledgerId?: string) {
  const catMap = new Map(data.categories.map((c) => [c.id, c]));
  const byCat = new Map<string, number>();
  let spentTotal = 0;
  for (const t of data.transactions) {
    if (t.type !== 'expense' || !t.date.startsWith(ym)) continue;
    if (ledgerId && (t.ledgerId || 'default') !== ledgerId) continue;
    const amt = netExpense(t);
    spentTotal += amt;
    const k = t.categoryId || '';
    byCat.set(k, (byCat.get(k) || 0) + amt);
    const parentId = catMap.get(k)?.parentId;
    if (parentId) byCat.set(parentId, (byCat.get(parentId) || 0) + amt);
  }
  const lines: BudgetLine[] = data.budgets.map((b) => ({
    ...b,
    spent: b.categoryId ? byCat.get(b.categoryId) || 0 : spentTotal,
  }));
  return {
    total: lines.find((l) => !l.categoryId) || null,
    cats: lines.filter((l) => l.categoryId),
    spentTotal,
  };
}
