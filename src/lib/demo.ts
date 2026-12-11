import dayjs from 'dayjs';
import type { DataSet, Transaction, TxTemplate } from './types';
import { uid } from './utils';

/** 生成一套贴近真实日常的演示账单与常用模板（包含二级分类、待报销、已报销、部分退款、收入与转账） */
export function buildDemoData(data: DataSet, ledgerId: string): {
  transactions: Transaction[];
  templates: TxTemplate[];
  addBudget: boolean;
} {
  const byType = (t: string) => data.accounts.find((a) => a.type === t && !a.archived)?.id ?? data.accounts[0]?.id ?? '';
  const cash = byType('cash');
  const debit = byType('debit');
  const alipay = byType('alipay');
  const wechat = byType('wechat');
  const credit = byType('credit');

  const hasCat = (id: string) => data.categories.some((c) => c.id === id);
  const cat = (id: string, fallback: string) => (hasCat(id) ? id : fallback);

  const now = dayjs();
  const ym = now.format('YYYY-MM');
  const curDay = now.date();
  const d = (day: number, hm: string) => {
    const safeDay = Math.max(1, Math.min(day, curDay));
    return `${ym}-${String(safeDay).padStart(2, '0')} ${hm}`;
  };
  const prevYm = now.subtract(1, 'month').format('YYYY-MM');
  const pd = (day: number, hm: string) => `${prevYm}-${String(day).padStart(2, '0')} ${hm}`;

  const base = Date.now() - 100_000;
  const rows: Omit<Transaction, 'id' | 'createdAt' | 'recurringId' | 'ledgerId'>[] = [
    // 本月收入
    { type: 'income', amount: 1850000, categoryId: cat('income_0', 'income_0'), accountId: debit, toAccountId: null, date: d(5, '10:15'), note: '月度工资入账' },
    { type: 'income', amount: 68000, categoryId: cat('income_2', 'income_0'), accountId: alipay, toAccountId: null, date: d(8, '09:30'), note: '货币基金月度收益' },
    // 本月典型日常支出（含二级分类）
    { type: 'expense', amount: 320000, categoryId: cat('expense_3_sub_0', 'expense_3'), accountId: debit, toAccountId: null, date: d(1, '10:00'), note: '本月房租' },
    { type: 'expense', amount: 1800, categoryId: cat('expense_0_sub_0', 'expense_0'), accountId: wechat, toAccountId: null, date: d(curDay, '08:42'), note: '瑞幸生椰拿铁' },
    { type: 'expense', amount: 3600, categoryId: cat('expense_0_sub_1', 'expense_0'), accountId: alipay, toAccountId: null, date: d(curDay, '12:18'), note: '工作日轻食午餐' },
    { type: 'expense', amount: 600, categoryId: cat('expense_2_sub_0', 'expense_2'), accountId: alipay, toAccountId: null, date: d(curDay, '08:15'), note: '早高峰地铁' },
    // 演示「待报销」
    { type: 'expense', amount: 48600, categoryId: cat('expense_2_sub_2', 'expense_2'), accountId: credit, toAccountId: null, date: d(Math.max(1, curDay - 1), '18:20'), note: '出差高铁往返票', reimbursable: true, reimbursed: false },
    { type: 'expense', amount: 12800, categoryId: cat('expense_2_sub_1', 'expense_2'), accountId: wechat, toAccountId: null, date: d(Math.max(1, curDay - 2), '21:10'), note: '客户拜访打车', reimbursable: true, reimbursed: false },
    // 演示「已报销」
    { type: 'expense', amount: 26500, categoryId: cat('expense_0_sub_3', 'expense_0'), accountId: credit, toAccountId: null, date: d(Math.max(1, curDay - 4), '20:05'), note: '团队加班聚餐', reimbursable: true, reimbursed: true },
    // 演示「部分退款抵扣」（原价 599，退款 180，净支出 419）
    { type: 'expense', amount: 59900, categoryId: cat('expense_1_sub_1', 'expense_1'), accountId: alipay, toAccountId: null, date: d(Math.max(1, curDay - 3), '14:35'), note: '冬季外套网购（退掉一件配饰）', refundAmount: 18000 },
    { type: 'expense', amount: 19800, categoryId: cat('expense_0_sub_3', 'expense_0'), accountId: wechat, toAccountId: null, date: d(Math.max(1, curDay - 5), '19:40'), note: '周末朋友火锅' },
    { type: 'expense', amount: 8900, categoryId: cat('expense_1_sub_0', 'expense_1'), accountId: wechat, toAccountId: null, date: d(Math.max(1, curDay - 6), '16:12'), note: '超市日用采买' },
    { type: 'expense', amount: 14900, categoryId: cat('expense_15', 'expense_0'), accountId: alipay, toAccountId: null, date: d(Math.max(1, curDay - 7), '19:00'), note: '健身房月卡续费' },
    // 转账示例
    { type: 'transfer', amount: 200000, categoryId: null, accountId: debit, toAccountId: alipay, date: d(6, '11:05'), note: '转入零花钱' },
    // 上月几笔（让统计页环比/趋势曲线更有立体感）
    { type: 'income', amount: 1850000, categoryId: cat('income_0', 'income_0'), accountId: debit, toAccountId: null, date: pd(5, '10:10'), note: '上月工资' },
    { type: 'expense', amount: 320000, categoryId: cat('expense_3_sub_0', 'expense_3'), accountId: debit, toAccountId: null, date: pd(1, '09:50'), note: '上月房租' },
    { type: 'expense', amount: 142000, categoryId: cat('expense_0_sub_2', 'expense_0'), accountId: wechat, toAccountId: null, date: pd(15, '19:30'), note: '上月餐饮汇总' },
    { type: 'expense', amount: 86000, categoryId: cat('expense_1_sub_1', 'expense_1'), accountId: credit, toAccountId: null, date: pd(20, '21:15'), note: '上月电商购物' },
    { type: 'expense', amount: 34000, categoryId: cat('expense_2_sub_0', 'expense_2'), accountId: cash, toAccountId: null, date: pd(25, '08:30'), note: '上月交通出行' },
  ];

  const transactions: Transaction[] = rows.map((r, i) => ({
    ...r,
    id: uid(),
    ledgerId,
    recurringId: null,
    createdAt: base + i * 1000,
  }));

  const templates: TxTemplate[] = [
    { id: uid(), name: '瑞幸咖啡', type: 'expense', amount: 1800, categoryId: cat('expense_0_sub_0', 'expense_0'), accountId: wechat, toAccountId: null, note: '瑞幸咖啡' },
    { id: uid(), name: '地铁通勤', type: 'expense', amount: 600, categoryId: cat('expense_2_sub_0', 'expense_2'), accountId: alipay, toAccountId: null, note: '地铁通勤' },
    { id: uid(), name: '工作日午餐', type: 'expense', amount: 3200, categoryId: cat('expense_0_sub_1', 'expense_0'), accountId: alipay, toAccountId: null, note: '工作日午餐' },
  ];

  const addBudget = !data.budgets.some((b) => !b.categoryId);
  return { transactions, templates, addBudget };
}
