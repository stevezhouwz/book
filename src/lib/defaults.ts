import type { Account, AccountType, Category, Ledger, Settings } from './types';

export const PALETTE = [
  '#D96B52', '#C98A3D', '#B89B5E', '#3D8B68', '#2F8A8C', '#4676A6',
  '#5C6B8A', '#7C658C', '#B85D74', '#C45555', '#6E6B66', '#3F444C',
];

export const CURRENCIES = ['¥', '$', '€', '£', 'HK$', '₩', 'NT$'];

export const ACCOUNT_TYPES: { type: AccountType; label: string; icon: string; color: string }[] = [
  { type: 'cash', label: '现金', icon: 'cash', color: '#C98A3D' },
  { type: 'debit', label: '储蓄卡', icon: 'bank', color: '#4676A6' },
  { type: 'credit', label: '信用卡', icon: 'card', color: '#C45555' },
  { type: 'alipay', label: '支付宝', icon: 'wallet', color: '#2F75C2' },
  { type: 'wechat', label: '微信', icon: 'chat', color: '#2E9662' },
  { type: 'invest', label: '投资理财', icon: 'stock', color: '#7C658C' },
  { type: 'other', label: '其他', icon: 'coins', color: '#6E6B66' },
];

export const accountTypeLabel = (t: AccountType) => ACCOUNT_TYPES.find((x) => x.type === t)?.label ?? '其他';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  currency: '¥',
  glassOpacity: 0.62,
  currentLedgerId: 'default',
  nickname: '流光记账用户',
  avatar: 'preset:default',
  hideAmounts: false,
  templates: [],
  lockEnabled: false,
  patternHash: '',
  biometric: false,
  lockDelay: 60,
};

export function defaultLedgers(): Ledger[] {
  return [
    { id: 'default', name: '默认账本', icon: 'wallet', color: '#2563EB', sort: 0, archived: 0, createdAt: Date.now() },
  ];
}

const EXPENSE: [string, string, string][] = [
  ['餐饮', 'utensils', '#D96B52'], ['购物', 'bag', '#B85D74'], ['交通', 'bus', '#4676A6'],
  ['住房', 'home', '#7C658C'], ['日用', 'cart', '#2F8A8C'], ['零食', 'coffee', '#C98A3D'],
  ['娱乐', 'game', '#5C6B8A'], ['服饰', 'shirt', '#C27488'], ['通讯', 'phone', '#3D7EA6'],
  ['水电', 'zap', '#B89B5E'], ['医疗', 'health', '#C45555'], ['教育', 'edu', '#3D8B68'],
  ['人情', 'gift', '#C96868'], ['旅行', 'plane', '#3A8891'], ['汽车', 'car', '#525866'],
  ['运动', 'gym', '#2E9662'], ['宠物', 'pet', '#B57B45'], ['其他', 'more', '#787570'],
];

const INCOME: [string, string, string][] = [
  ['工资', 'briefcase', '#2E9662'], ['奖金', 'award', '#C98A3D'], ['理财', 'trending', '#7C658C'],
  ['兼职', 'coins', '#4676A6'], ['红包', 'gift', '#C45555'], ['报销', 'receipt', '#2F8A8C'],
  ['其他', 'more', '#787570'],
];

const SUB_EXPENSE: Record<string, [string, string][]> = {
  expense_0: [['早餐', 'coffee'], ['午餐', 'utensils'], ['晚餐', 'utensils'], ['聚餐', 'users'], ['外卖', 'cart']],
  expense_1: [['日用百货', 'cart'], ['网购', 'bag'], ['数码', 'laptop']],
  expense_2: [['地铁公交', 'bus'], ['打车', 'car'], ['高铁机票', 'plane'], ['加油', 'fuel']],
  expense_3: [['房租', 'home'], ['物业', 'home'], ['维修', 'hammer']],
  expense_10: [['门诊', 'health'], ['买药', 'pill'], ['体检', 'health']],
  expense_11: [['书籍', 'book'], ['课程', 'edu']],
};

export function defaultCategories(): Category[] {
  const mk = (type: 'expense' | 'income', list: [string, string, string][]) =>
    list.map(([name, icon, color], i) => ({ id: `${type}_${i}`, name, type, icon, color, sort: i, parentId: null }));
  const parents = [...mk('expense', EXPENSE), ...mk('income', INCOME)];
  const subs: Category[] = [];
  for (const [pid, items] of Object.entries(SUB_EXPENSE)) {
    const p = parents.find((x) => x.id === pid);
    if (!p) continue;
    items.forEach(([name, icon], i) => {
      subs.push({ id: `${pid}_sub_${i}`, name, type: 'expense', icon, color: p.color, sort: i, parentId: pid });
    });
  }
  return [...parents, ...subs];
}

export function defaultAccounts(): Account[] {
  const t = Date.now();
  const list: [string, AccountType][] = [
    ['现金', 'cash'], ['储蓄卡', 'debit'], ['支付宝', 'alipay'], ['微信', 'wechat'], ['信用卡', 'credit'],
  ];
  return list.map(([name, type], i) => {
    const meta = ACCOUNT_TYPES.find((x) => x.type === type)!;
    return { id: `acc_${i}`, name, type, initBalance: 0, color: meta.color, icon: meta.icon, sort: i, archived: 0, createdAt: t };
  });
}
