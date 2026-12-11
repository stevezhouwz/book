/** 所有金额均以「分」为单位的整数存储，避免浮点误差 */
export type TxType = 'expense' | 'income' | 'transfer';
export type CatType = 'expense' | 'income';
export type AccountType = 'cash' | 'debit' | 'credit' | 'alipay' | 'wechat' | 'invest' | 'other';
export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initBalance: number;
  color: string;
  icon: string;
  sort: number;
  archived: number;
  createdAt: number;
}

export interface Ledger {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort: number;
  archived: number;
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  type: CatType;
  icon: string;
  color: string;
  sort: number;
  /** 二级分类所属的一级分类 ID */
  parentId?: string | null;
}

export interface Transaction {
  id: string;
  type: TxType;
  amount: number;
  categoryId: string | null;
  accountId: string;
  toAccountId: string | null;
  /** 所属账本 ID（缺省视为 'default'） */
  ledgerId?: string | null;
  /** YYYY-MM-DD HH:mm */
  date: string;
  note: string;
  recurringId: string | null;
  /** 是否标记为待报销（仅支出） */
  reimbursable?: boolean;
  /** 是否已完成报销 */
  reimbursed?: boolean;
  /** 已退款金额（分，抵扣支出与账户扣款） */
  refundAmount?: number;
  createdAt: number;
}

export interface TxTemplate {
  id: string;
  name: string;
  type: TxType;
  amount: number;
  categoryId: string | null;
  accountId: string;
  toAccountId: string | null;
  note: string;
}

export interface Budget {
  id: string;
  /** null 表示月度总预算 */
  categoryId: string | null;
  amount: number;
}

export interface Recurring {
  id: string;
  type: TxType;
  amount: number;
  categoryId: string | null;
  accountId: string;
  toAccountId: string | null;
  note: string;
  frequency: Frequency;
  /** YYYY-MM-DD */
  nextDate: string;
  endDate: string | null;
  enabled: number;
  createdAt: number;
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  currency: string;
  /** 液态玻璃不透明度 0.30 ~ 0.92 */
  glassOpacity: number;
  currentLedgerId: string;
  nickname: string;
  avatar: string;
  hideAmounts: boolean;
  templates: TxTemplate[];
  lockEnabled: boolean;
  patternHash: string;
  biometric: boolean;
  /** 切到后台多少秒后重新上锁 */
  lockDelay: number;
}

export interface DataSet {
  ledgers: Ledger[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurring: Recurring[];
}
