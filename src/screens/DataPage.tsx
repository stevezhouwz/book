import { useState } from 'react';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import dayjs from 'dayjs';
import { useApp } from '../lib/store';
import { Group, PageShell, Progress, Row } from '../components/ui';
import { parseBillFile, parseJSON, toCSV, toJSON } from '../lib/backup';
import { openBinaryFile, openTextFile, saveTextFile } from '../lib/platform';
import { defaultAccounts, defaultCategories, defaultLedgers } from '../lib/defaults';
import { buildDemoData } from '../lib/demo';
import { uid } from '../lib/utils';

interface ImportProgress {
  pct: number;
  stage: string;
  detail?: string;
  done?: boolean;
  error?: string;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 50));

export function DataPage() {
  const data = useApp((s) => s.data);
  const { toast, confirm, replaceAll, appendData } = useApp.getState();
  const [busy, setBusy] = useState(false);
  const [imp, setImp] = useState<ImportProgress | null>(null);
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

  const currentLedgerId = useApp((s) => s.settings.currentLedgerId || 'default');

  const importBill = () =>
    run(async () => {
      const file = await openBinaryFile('.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      if (!file) return;
      try {
        setImp({ pct: 25, stage: '正在读取并解析账单…', detail: file.name });
        await tick();
        const res = await parseBillFile(file.name, file.buffer, data, currentLedgerId);
        const expCount = res.txs.filter((t) => t.type === 'expense').length;
        const incCount = res.txs.filter((t) => t.type === 'income').length;
        const extra = [
          res.newCats.length ? `新建 ${res.newCats.length} 个分类` : '',
          res.newAccs.length ? `新建 ${res.newAccs.length} 个账户` : '',
          res.skipped ? `已跳过 ${res.skipped} 笔不计收支/关闭订单` : '',
          res.deduped ? `已自动去重 ${res.deduped} 笔` : '',
        ]
          .filter(Boolean)
          .join('；');
        setImp(null);
        const ok = await confirm({
          title: `导入${res.platform}？`,
          message: `识别到 ${res.txs.length} 笔有效记录（支出 ${expCount} 笔、收入 ${incCount} 笔）。${extra ? extra + '。' : ''}`,
          okText: '确认导入',
        });
        if (!ok) return;
        setImp({ pct: 75, stage: `正在写入${res.platform}…`, detail: `共 ${res.txs.length} 笔记录` });
        await tick();
        await appendData({ transactions: res.txs, categories: res.newCats, accounts: res.newAccs });
        setImp({
          pct: 100,
          stage: '导入成功！',
          detail: `已导入 ${res.txs.length} 笔（支出 ${expCount} · 收入 ${incCount}）`,
          done: true,
        });
      } catch (e) {
        setImp({
          pct: 100,
          stage: '导入未完成',
          error: String((e as Error)?.message ?? e),
          done: true,
        });
      }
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
        <Row
          icon="trending"
          color="#4676A6"
          title="微信 / 支付宝 / CSV 账单导入"
          sub="支持微信 .xlsx/.csv、支付宝 .csv（自动识别编码与去重）"
          onClick={importBill}
        />
        <Row
          icon="sparkles"
          color="#7C658C"
          title="填充演示数据"
          sub="生成 19 笔日常账单（含待报销/退款/二级分类）与 3 个模板"
          onClick={() =>
            run(async () => {
              const demo = buildDemoData(data, currentLedgerId);
              await appendData({
                transactions: demo.transactions,
                budgets: demo.addBudget ? [{ id: uid(), categoryId: null, amount: 500000 }] : [],
              });
              useApp.getState().updateSettings({ templates: demo.templates });
              toast(`已填充 ${demo.transactions.length} 笔演示账单与 3 个快捷模板`, 'success');
            })
          }
        />
      </Group>
      <p className="page-tip">
        支持直接导入微信支付导出的 .xlsx / .csv 账单、支付宝导出的 .csv 账单（自动处理 GBK 中文编码与去重），以及本软件导出的标准 CSV。
      </p>
      <Group>
        <Row title="清空所有数据" danger onClick={clearAll} chevron={false} />
      </Group>

      {imp && (
        <div className="dialog-root" role="dialog" aria-modal="true" aria-label={imp.stage}>
          <div className="dialog-backdrop" onClick={() => imp.done && setImp(null)} />
          <div className="dialog card imp-dialog">
            <div className="imp-head">
              {imp.error ? (
                <CircleAlert size={22} className="neg" />
              ) : imp.done ? (
                <CheckCircle2 size={22} style={{ color: 'var(--income)' }} />
              ) : null}
              <h3>{imp.stage}</h3>
              <span className="num muted">{imp.pct}%</span>
            </div>
            <Progress value={imp.pct / 100} color={imp.error ? 'var(--expense)' : imp.done ? 'var(--income)' : undefined} />
            {(imp.error || imp.detail) && (
              <p className={imp.error ? 'neg' : undefined} style={{ marginTop: 12, marginBottom: imp.done ? 16 : 4 }}>
                {imp.error || imp.detail}
              </p>
            )}
            {imp.done && (
              <button className="btn btn-primary block" onClick={() => setImp(null)}>
                {imp.error ? '关闭' : '完成'}
              </button>
            )}
          </div>
        </div>
      )}
    </PageShell>
  );
}
