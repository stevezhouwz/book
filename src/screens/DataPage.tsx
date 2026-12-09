import { useState } from 'react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { Group, PageShell, Row } from '../components/ui';
import { parseCSV, parseJSON, toCSV, toJSON } from '../lib/backup';
import { openTextFile, saveTextFile } from '../lib/platform';
import { defaultAccounts, defaultCategories, defaultLedgers } from '../lib/defaults';

export function DataPage() {
  const data = useApp((s) => s.data);
  const { toast, confirm, replaceAll, appendData } = useApp.getState();
  const [busy, setBusy] = useState(false);
  const stamp = dayjs().format('YYYYMMDD-HHmm');

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast('操作失败：' + String((e as Error)?.message ?? e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportJSON = () =>
    run(async () => {
      if (await saveTextFile(`流光记账备份-${stamp}.json`, toJSON(data), 'json')) toast('备份已导出', 'success');
    });

  const exportCSV = () =>
    run(async () => {
      if (await saveTextFile(`流光记账账单-${stamp}.csv`, toCSV(data), 'csv')) toast('CSV 已导出', 'success');
    });

  const importJSON = () =>
    run(async () => {
      const text = await openTextFile('.json,application/json');
      if (!text) return;
      const parsed = parseJSON(text);
      const ok = await confirm({
        title: '恢复备份？',
        message: `将用备份中的 ${parsed.transactions.length} 笔记录覆盖当前全部数据，此操作不可撤销。`,
        okText: '覆盖恢复',
        danger: true,
      });
      if (!ok) return;
      await replaceAll(parsed);
      toast('数据已恢复', 'success');
    });

  const importCSV = () =>
    run(async () => {
      const text = await openTextFile('.csv,text/csv');
      if (!text) return;
      const { txs, newCats, newAccs } = parseCSV(text, data);
      const ok = await confirm({
        title: '导入 CSV？',
        message: `将追加 ${txs.length} 笔记录${newCats.length ? `，新建 ${newCats.length} 个分类` : ''}${newAccs.length ? `，新建 ${newAccs.length} 个账户` : ''}。`,
        okText: '导入',
      });
      if (!ok) return;
      await appendData({ transactions: txs, categories: newCats, accounts: newAccs });
      toast(`成功导入 ${txs.length} 笔`, 'success');
    });

  const clearAll = () =>
    run(async () => {
      const ok = await confirm({
        title: '清空所有数据？',
        message: '所有账单、账户、预算将被永久删除，建议先导出备份。',
        okText: '永久清空',
        danger: true,
      });
      if (!ok) return;
      await replaceAll({ ledgers: defaultLedgers(), accounts: defaultAccounts(), categories: defaultCategories(), transactions: [], budgets: [], recurring: [] });
      toast('已清空并恢复默认设置');
    });

  return (
    <PageShell title="备份与恢复">
      <section className="card data-summary">
        <div>
          <b className="num">{data.transactions.length}</b>
          <span>账单</span>
        </div>
        <div>
          <b className="num">{data.accounts.length}</b>
          <span>账户</span>
        </div>
        <div>
          <b className="num">{data.categories.length}</b>
          <span>分类</span>
        </div>
        <div>
          <b className="num">{data.budgets.length + data.recurring.length}</b>
          <span>预算/周期</span>
        </div>
      </section>

      <Group title="导出">
        <Row icon="database" color="#3F444C" title="完整备份（JSON）" sub="包含全部数据，可用于恢复" onClick={exportJSON} />
        <Row icon="receipt" color="#2E7D62" title="导出账单（CSV）" sub="可用 Excel / WPS 打开分析" onClick={exportCSV} />
      </Group>
      <Group title="导入">
        <Row icon="repeat" color="#C98A3D" title="从 JSON 备份恢复" sub="将覆盖当前所有数据" onClick={importJSON} />
        <Row icon="trending" color="#4676A6" title="从 CSV 导入账单" sub="追加到现有数据" onClick={importCSV} />
      </Group>
      <p className="page-tip">
        CSV 格式：日期, 类型, 金额, 分类, 账户, 转入账户, 备注。类型填「支出 / 收入 / 转账」，日期如 2026-01-31 12:30。
      </p>
      <Group>
        <Row title="清空所有数据" danger onClick={clearAll} chevron={false} />
      </Group>
    </PageShell>
  );
}
