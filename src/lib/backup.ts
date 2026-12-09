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
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim()));
}

function decodeCSV(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('gb18030').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

function normalizeDate(raw: string): string | null {
  let s = raw.trim().replace(/\//g, '-');
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) s += ' 12:00';
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')} ${m[4].padStart(2, '0')}:${m[5]}`;
}

function inferCategoryName(type: 'expense' | 'income', rawCat: string, text: string): string {
  const hay = `${rawCat} ${text}`;
  if (type === 'income') {
    if (/工资|薪资|发薪/.test(hay)) return '工资';
    if (/奖金|年终/.test(hay)) return '奖金';
    if (/理财|利息|收益|分红|基金/.test(hay)) return '理财';
    if (/红包/.test(hay)) return '红包';
    if (/报销/.test(hay)) return '报销';
    if (/兼职|劳务/.test(hay)) return '兼职';
    return '其他';
  }
  if (/餐饮|美食|美团|饿了么|肯德基|麦当劳|星巴克|瑞幸|喜茶|霸王茶姬|蜜雪|奶茶|咖啡|外卖|饭|面|火锅|烧烤/.test(hay)) return '餐饮';
  if (/零食|水果|蛋糕|面包|甜品/.test(hay)) return '零食';
  if (/交通|出行|滴滴|高德|打车|地铁|公交|铁路|12306|航空|机票|单车|哈啰/.test(hay)) return '交通';
  if (/加油|停车|高速|汽车|洗车|违章/.test(hay)) return '汽车';
  if (/房租|住房|物业|房贷/.test(hay)) return '住房';
  if (/水电|燃气|电费|水费|供暖/.test(hay)) return '水电';
  if (/话费|宽带|通讯|联通|移动|电信/.test(hay)) return '通讯';
  if (/医疗|医院|药店|诊所|体检|门诊/.test(hay)) return '医疗';
  if (/教育|学习|书籍|课程|培训/.test(hay)) return '教育';
  if (/服饰|衣服|鞋|优衣库|zara/i.test(hay)) return '服饰';
  if (/娱乐|电影|游戏|视频|会员|网易云|腾讯视频|爱奇艺|B站/i.test(hay)) return '娱乐';
  if (/日用|百货|超市|便利店|盒马|山姆|罗森|711|全家/.test(hay)) return '日用';
  if (/购物|淘宝|京东|拼多多|天猫|数码|小米|苹果|apple/i.test(hay)) return '购物';
  if (/红包|转账|人情|礼金/.test(hay)) return '人情';
  if (/宠物|猫|狗/.test(hay)) return '宠物';
  if (/运动|健身/.test(hay)) return '运动';
  if (/旅行|酒店|民宿|携程|去哪儿|飞猪/.test(hay)) return '旅行';
  return '其他';
}

export interface ImportBillResult {
  platform: '微信账单' | '支付宝账单' | '标准 CSV';
  txs: Transaction[];
  newCats: Category[];
  newAccs: Account[];
  skipped: number;
  deduped: number;
}

/** 自动解析微信（XLSX/CSV）、支付宝（CSV/GBK）或标准 CSV 账单 */
export async function parseBillFile(
  fileName: string,
  buffer: ArrayBuffer,
  data: DataSet,
  ledgerId: string,
): Promise<ImportBillResult> {
  const bytes = new Uint8Array(buffer);
  const isXlsx = /\.(xlsx|xls)$/i.test(fileName) || (bytes[0] === 0x50 && bytes[1] === 0x4b);

  let rows: string[][] = [];
  if (isXlsx) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(buffer, { type: 'array' });
    const first = wb.SheetNames[0];
    if (!first) throw new Error('Excel 文件中没有工作表');
    const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[first], { header: 1, defval: '', raw: false });
    rows = raw
      .map((r) => r.map((c) => String(c ?? '').trim()))
      .filter((r) => r.some(Boolean));
  } else {
    rows = csvRows(decodeCSV(buffer));
  }

  if (rows.length < 2) throw new Error('文件中没有有效数据行');

  // 扫描表头行（微信/支付宝前几行通常为导出信息说明）
  let headerIdx = -1;
  let platform: ImportBillResult['platform'] = '标准 CSV';
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const h = rows[i].map((x) => x.trim());
    if (h.includes('交易时间') && (h.includes('金额(元)') || h.includes('金额') || h.includes('金额（元）'))) {
      headerIdx = i;
      platform = h.includes('交易分类') || h.includes('收/付款方式') ? '支付宝账单' : '微信账单';
      break;
    }
    if (h.includes('日期') && h.includes('金额')) {
      headerIdx = i;
      platform = '标准 CSV';
      break;
    }
  }
  if (headerIdx < 0) throw new Error('未识别到表头（支持微信支付 XLSX/CSV、支付宝 CSV 及本软件导出的 CSV）');

  const header = rows[headerIdx].map((h) => h.trim());
  const idxAny = (...names: string[]) => {
    for (const n of names) {
      const k = header.indexOf(n);
      if (k >= 0) return k;
    }
    return -1;
  };

  const cats = [...data.categories];
  const accs = [...data.accounts];
  const newCats: Category[] = [];
  const newAccs: Account[] = [];

  const existingKeys = new Set(
    data.transactions.map((t) => `${t.date}|${t.type}|${t.amount}|${(t.note || '').trim()}`),
  );

  const findAcc = (rawName: string, fallback: string) => {
    const s = rawName.trim();
    let targetName = fallback;
    if (s && s !== '/') {
      if (/微信|零钱/.test(s)) targetName = '微信';
      else if (/支付宝|余额|花呗/.test(s)) targetName = s.includes('花呗') ? '信用卡' : '支付宝';
      else if (/信用卡/.test(s)) targetName = '信用卡';
      else if (/储蓄卡|银行|卡\(/.test(s)) targetName = '储蓄卡';
      else if (/现金/.test(s)) targetName = '现金';
      else targetName = s.replace(/\(.*?\)/g, '').trim() || fallback;
    }
    let a = accs.find((x) => x.name === targetName) ?? accs.find((x) => x.name.includes(targetName));
    if (!a) {
      const meta = ACCOUNT_TYPES.find((t) => t.label === targetName) ?? ACCOUNT_TYPES[ACCOUNT_TYPES.length - 1];
      a = {
        id: uid(),
        name: targetName,
        type: meta.type,
        initBalance: 0,
        color: meta.color,
        icon: meta.icon,
        sort: accs.length,
        archived: 0,
        createdAt: Date.now(),
      };
      accs.push(a);
      newAccs.push(a);
    }
    return a.id;
  };

  const findCat = (name: string, type: 'expense' | 'income') => {
    const clean = name.trim() || '其他';
    let c = cats.find((x) => !x.parentId && x.name === clean && x.type === type);
    if (!c) c = cats.find((x) => x.name === clean && x.type === type);
    if (!c) {
      c = { id: uid(), name: clean, type, icon: 'more', color: PALETTE[cats.length % PALETTE.length], sort: cats.length, parentId: null };
      cats.push(c);
      newCats.push(c);
    }
    return c.id;
  };

  const txs: Transaction[] = [];
  let skipped = 0;
  let deduped = 0;
  const dataRows = rows.slice(headerIdx + 1);

  if (platform === '标准 CSV') {
    const iDate = idxAny('日期');
    const iType = idxAny('类型');
    const iAmt = idxAny('金额');
    const iCat = idxAny('分类');
    const iAcc = idxAny('账户');
    const iTo = idxAny('转入账户');
    const iNote = idxAny('备注');

    dataRows.forEach((r, n) => {
      const rawAmt = parseFloat((r[iAmt] || '').replace(/[,¥$\s]/g, ''));
      if (isNaN(rawAmt) || rawAmt === 0) return;
      const label = iType >= 0 ? r[iType]?.trim() : '';
      const type: TxType = label === '收入' ? 'income' : label === '转账' ? 'transfer' : 'expense';
      const date = normalizeDate(r[iDate] || '');
      if (!date) return;
      const amount = Math.round(Math.abs(rawAmt) * 100);
      const note = iNote >= 0 ? (r[iNote] || '').trim() : '';
      const key = `${date}|${type}|${amount}|${note}`;
      if (existingKeys.has(key)) {
        deduped++;
        return;
      }
      existingKeys.add(key);
      txs.push({
        id: uid(),
        type,
        amount,
        categoryId: type === 'transfer' ? null : findCat(iCat >= 0 ? r[iCat] || '' : '', type),
        accountId: findAcc(iAcc >= 0 ? r[iAcc] || '' : '', '现金'),
        toAccountId: type === 'transfer' ? findAcc(iTo >= 0 ? r[iTo] || '' : '', '储蓄卡') : null,
        ledgerId,
        date,
        note,
        recurringId: null,
        createdAt: Date.now() + n,
      });
    });
  } else {
    // 微信账单 / 支付宝账单
    const iDate = idxAny('交易时间');
    const iIo = idxAny('收/支');
    const iAmt = idxAny('金额(元)', '金额（元）', '金额');
    const iCat = idxAny('交易分类', '交易类型');
    const iPeer = idxAny('交易对方');
    const iItem = idxAny('商品说明', '商品');
    const iPay = idxAny('收/付款方式', '支付方式');
    const iStatus = idxAny('交易状态', '当前状态');
    const iNote = idxAny('备注');
    const defaultAcc = platform === '微信账单' ? '微信' : '支付宝';

    dataRows.forEach((r, n) => {
      const status = iStatus >= 0 ? (r[iStatus] || '').trim() : '';
      if (/已关闭|交易关闭|失败/.test(status)) {
        skipped++;
        return;
      }
      const io = iIo >= 0 ? (r[iIo] || '').trim() : '';
      if (io !== '支出' && io !== '收入') {
        skipped++;
        return;
      }
      const type: 'expense' | 'income' = io === '收入' ? 'income' : 'expense';
      const rawAmt = parseFloat((r[iAmt] || '').replace(/[,¥$\s元]/g, ''));
      if (isNaN(rawAmt) || rawAmt <= 0) {
        skipped++;
        return;
      }
      const date = normalizeDate(r[iDate] || '');
      if (!date) {
        skipped++;
        return;
      }

      const peer = iPeer >= 0 ? (r[iPeer] || '').trim() : '';
      const item = iItem >= 0 ? (r[iItem] || '').trim() : '';
      const rawNote = iNote >= 0 ? (r[iNote] || '').trim() : '';
      const rawCat = iCat >= 0 ? (r[iCat] || '').trim() : '';
      const noteParts = [peer, item !== '/' && item !== peer ? item : '', rawNote !== '/' ? rawNote : ''].filter(Boolean);
      const note = noteParts.join(' · ').slice(0, 60);

      const amount = Math.round(rawAmt * 100);
      const key = `${date}|${type}|${amount}|${note}`;
      if (existingKeys.has(key)) {
        deduped++;
        return;
      }
      existingKeys.add(key);

      const catName = inferCategoryName(type, rawCat, `${peer} ${item} ${rawNote}`);
      txs.push({
        id: uid(),
        type,
        amount,
        categoryId: findCat(catName, type),
        accountId: findAcc(iPay >= 0 ? r[iPay] || '' : '', defaultAcc),
        toAccountId: null,
        ledgerId,
        date,
        note,
        recurringId: null,
        createdAt: Date.now() + n,
      });
    });
  }

  if (!txs.length && deduped > 0) throw new Error(`文件中的 ${deduped} 笔账单已全部导入过，无需重复导入`);
  if (!txs.length) throw new Error('没有解析到有效的收支记录');
  return { platform, txs, newCats, newAccs, skipped, deduped };
}
