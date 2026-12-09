import type { Account, AccountType, Category, Settings } from './types';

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
  lockEnabled: false,
  patternHash: '',
  biometric: false,
  lockDelay: 60,
};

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

export function defaultCategories(): Category[] {
  const mk = (type: 'expense' | 'income', list: [string, string, string][]) =>
    list.map(([name, icon, color], i) => ({ id: `${type}_${i}`, name, type, icon, color, sort: i }));
  return [...mk('expense', EXPENSE), ...mk('income', INCOME)];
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
