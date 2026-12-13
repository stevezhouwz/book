import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Sheet } from './Sheet';

const PRIVACY_KEY = 'lumen.privacy.accepted.v1';

export function isPrivacyAccepted(): boolean {
  try {
    return localStorage.getItem(PRIVACY_KEY) === '1';
  } catch {
    return true;
  }
}

export function setPrivacyAccepted() {
  try {
    localStorage.setItem(PRIVACY_KEY, '1');
  } catch {
    // ignore
  }
}

export function LegalReaderSheet({
  kind,
  onClose,
}: {
  kind: 'privacy' | 'terms' | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!kind} onClose={onClose} title={kind === 'privacy' ? '隐私政策' : '用户协议'}>
      {kind === 'privacy' ? (
        <div className="legal-doc">
          <p className="muted small">更新日期：2026年12月13日 ｜ 包名：com.zhoudw.lumenledger</p>
          <h4>1. 数据仅用于个人记账</h4>
          <p>未登录时，您的账单、账户与预算全部保存在手机本机，不上传任何服务器。仅当您主动注册/登录账号开启云同步时，才会通过 HTTPS 加密通道同步至您的专属云空间。</p>
          <h4>2. 零广告与零设备追踪</h4>
          <p>本应用不接入任何第三方广告或统计追踪 SDK，不收集 IMEI、OAID、通讯录、精准定位等敏感设备信息。</p>
          <h4>3. 权限最小化</h4>
          <p>仅在您主动同步/检查更新时使用网络权限；仅在您手动选择头像或导入账单时通过系统选择器读取选中的单个文件。</p>
          <h4>4. 您的控制权</h4>
          <p>您可随时在「我的 → 备份与恢复」导出或清空本机数据，也可在「个人资料与云同步」中一键注销账号并删除云端备份。联系邮箱：871495272@qq.com。</p>
        </div>
      ) : (
        <div className="legal-doc">
          <p className="muted small">更新日期：2026年12月13日</p>
          <h4>1. 服务性质</h4>
          <p>流光记账是一款个人日常记账与收支整理工具，不提供支付结算、金融理财推荐或借贷服务。</p>
          <h4>2. 数据备份建议</h4>
          <p>您可离线使用全部核心记账功能，也建议开启云同步或定期导出 JSON/CSV 备份，避免设备损坏造成数据丢失。</p>
          <h4>3. 合规使用</h4>
          <p>请合法使用本应用，禁止针对云同步接口进行高频刷取或恶意攻击。如有疑问请联系：871495272@qq.com。</p>
        </div>
      )}
    </Sheet>
  );
}

/** 国内应用市场审核必备：首次启动隐私政策同意弹窗（同意前不发起任何联网请求） */
export function PrivacyDialog({ onAccept }: { onAccept: () => void }) {
  const [reading, setReading] = useState<'privacy' | 'terms' | null>(null);
  const [declined, setDeclined] = useState(false);

  return (
    <>
      {!reading && (
        <div className="dialog-root" role="dialog" aria-modal="true" aria-label="隐私政策与用户协议">
          <div className="dialog-backdrop" />
          <div className="dialog card update-dialog">
            <div className="update-badge">
              <ShieldCheck size={15} />
              <span>隐私保护提示</span>
            </div>
            <h3>欢迎使用流光记账</h3>
            <div className="legal-brief">
              <p>
                我们非常重视您的隐私与数据安全。在使用前，请阅读
                <button type="button" className="legal-link" onClick={() => setReading('terms')}>
                  《用户协议》
                </button>
                和
                <button type="button" className="legal-link" onClick={() => setReading('privacy')}>
                  《隐私政策》
                </button>
                。
              </p>
              <ul>
                <li>未登录时，所有账单数据仅保存在您的本机，不上传任何服务器；</li>
                <li>不收集 IMEI / 通讯录 / 定位信息，无第三方广告与追踪 SDK；</li>
                <li>仅在您主动开启云同步或检查更新时使用网络权限。</li>
              </ul>
              {declined && (
                <p className="neg small" style={{ marginTop: 8 }}>
                  您需同意《用户协议》和《隐私政策》后方可使用本应用；若不同意，可直接关闭退出应用。
                </p>
              )}
            </div>
            <div className="dialog-actions">
              <button className="btn btn-ghost" onClick={() => setDeclined(true)}>
                暂不同意
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setPrivacyAccepted();
                  onAccept();
                }}
              >
                同意并继续
              </button>
            </div>
          </div>
        </div>
      )}
      <LegalReaderSheet kind={reading} onClose={() => setReading(null)} />
    </>
  );
}
