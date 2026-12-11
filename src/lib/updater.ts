import pkg from '../../package.json';
import { isTauri } from './platform';

export const APP_VERSION: string = pkg.version;

const VERSION_URL = 'https://stevezhouwz.github.io/book/version.json';
const RELEASE_API = 'https://api.github.com/repos/stevezhouwz/book/releases/latest';
const DISMISSED_KEY = 'lumen.update.dismissed';

export interface ReleaseInfo {
  version: string;
  publishedAt?: string;
  notes: string;
  androidUrl: string;
  iosUrl: string;
  releaseUrl: string;
}

export type PlatformKind = 'android' | 'ios' | 'web';

export function detectPlatform(): PlatformKind {
  const ua = navigator.userAgent || '';
  if (isTauri()) {
    if (/android/i.test(ua)) return 'android';
    if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  }
  if (/android/i.test(ua) && !window.matchMedia('(display-mode: browser)').matches) return 'android';
  return 'web';
}

/** 语义化版本对比：a > b 返回 1，相等返回 0，a < b 返回 -1 */
export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export function dismissVersion(ver: string) {
  try {
    localStorage.setItem(DISMISSED_KEY, ver);
  } catch {
    // ignore
  }
}

export function isVersionDismissed(ver: string): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === ver;
  } catch {
    return false;
  }
}

async function fetchFromVersionJson(): Promise<ReleaseInfo | null> {
  const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) return null;
  const j = (await res.json()) as Partial<ReleaseInfo>;
  if (!j?.version) return null;
  const tag = `v${j.version.replace(/^v/i, '')}`;
  return {
    version: j.version.replace(/^v/i, ''),
    publishedAt: j.publishedAt,
    notes: j.notes || '包含体验优化与问题修复',
    androidUrl: j.androidUrl || `https://github.com/stevezhouwz/book/releases/download/${tag}/LumenLedger-Android.apk`,
    iosUrl: j.iosUrl || `https://github.com/stevezhouwz/book/releases/tag/${tag}`,
    releaseUrl: j.releaseUrl || `https://github.com/stevezhouwz/book/releases/tag/${tag}`,
  };
}

async function fetchFromGitHubRelease(): Promise<ReleaseInfo | null> {
  const res = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) return null;
  const j = (await res.json()) as {
    tag_name?: string;
    published_at?: string;
    body?: string;
    html_url?: string;
    assets?: { name?: string; browser_download_url?: string }[];
  };
  if (!j?.tag_name) return null;
  const ver = j.tag_name.replace(/^v/i, '');
  const apk = j.assets?.find((a) => /\.apk$/i.test(a.name || ''))?.browser_download_url;
  const htmlUrl = j.html_url || `https://github.com/stevezhouwz/book/releases/tag/${j.tag_name}`;
  return {
    version: ver,
    publishedAt: j.published_at?.slice(0, 10),
    notes: j.body?.trim() || '包含体验优化与问题修复',
    androidUrl: apk || htmlUrl,
    iosUrl: htmlUrl,
    releaseUrl: htmlUrl,
  };
}

/** 检查远程最新版本；自动检查时若用户已忽略该版本则返回 hasUpdate=false */
export async function checkForUpdate(manual = false): Promise<{
  hasUpdate: boolean;
  latest: ReleaseInfo | null;
}> {
  let latest: ReleaseInfo | null = null;
  try {
    latest = await fetchFromVersionJson();
  } catch {
    // fallback to GitHub Releases API
  }
  if (!latest) {
    try {
      latest = await fetchFromGitHubRelease();
    } catch {
      if (manual) throw new Error('检查更新失败，请检查网络连接后重试');
      return { hasUpdate: false, latest: null };
    }
  }
  if (!latest) return { hasUpdate: false, latest: null };
  const newer = compareSemver(latest.version, APP_VERSION) > 0;
  if (!newer) return { hasUpdate: false, latest };
  if (!manual && isVersionDismissed(latest.version)) return { hasUpdate: false, latest };
  return { hasUpdate: true, latest };
}
