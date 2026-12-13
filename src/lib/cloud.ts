import type { DataSet, TxTemplate } from './types';

const SUPABASE_URL = 'https://itsgnloghnylcayrjkyu.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Ja6Fdf4K-LfJb4ZYwvBd9A_R6acqvKX';

const SESSION_KEY = 'lumen.cloud.session';
const GUARD_KEY = 'lumen.auth.guard';
const MIN_AUTH_GAP_MS = 1500;
const MAX_FAILS = 5;

export interface CloudProfile {
  nickname?: string;
  avatar?: string;
  templates?: TxTemplate[];
}

interface AuthGuardState {
  fails: number;
  lockCount: number;
  lockedUntil: number;
  lastTryAt: number;
}

function readGuard(): AuthGuardState {
  try {
    const raw = localStorage.getItem(GUARD_KEY);
    if (raw) return JSON.parse(raw) as AuthGuardState;
  } catch {
    // ignore storage errors
  }
  return { fails: 0, lockCount: 0, lockedUntil: 0, lastTryAt: 0 };
}

function writeGuard(g: AuthGuardState) {
  try {
    localStorage.setItem(GUARD_KEY, JSON.stringify(g));
  } catch {
    // ignore
  }
}

/** 返回距离解除本地防暴破锁定的剩余秒数（0 表示未锁定） */
export function getAuthLockRemaining(): number {
  const g = readGuard();
  const rem = Math.ceil((g.lockedUntil - Date.now()) / 1000);
  return rem > 0 ? rem : 0;
}

function recordAuthFailure() {
  const g = readGuard();
  const fails = g.fails + 1;
  if (fails >= MAX_FAILS) {
    const lockCount = g.lockCount + 1;
    const lockSec = Math.min(300, 60 * 2 ** (lockCount - 1));
    writeGuard({ fails: 0, lockCount, lockedUntil: Date.now() + lockSec * 1000, lastTryAt: Date.now() });
  } else {
    writeGuard({ ...g, fails, lastTryAt: Date.now() });
  }
}

function clearAuthFailures() {
  writeGuard({ fails: 0, lockCount: 0, lockedUntil: 0, lastTryAt: Date.now() });
}

export interface CloudSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: { id: string; email: string };
}

export function loadSession(): CloudSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: CloudSession | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

function parseSession(json: Record<string, unknown>): CloudSession {
  const user = (json.user ?? {}) as Record<string, unknown>;
  const expiresIn = Number(json.expires_in ?? 3600);
  return {
    accessToken: String(json.access_token ?? ''),
    refreshToken: String(json.refresh_token ?? ''),
    expiresAt: Date.now() + expiresIn * 1000 - 30_000,
    user: {
      id: String(user.id ?? ''),
      email: String(user.email ?? ''),
    },
  };
}

async function authFetch(path: string, body: object, enforceGuard = false) {
  if (enforceGuard) {
    const rem = getAuthLockRemaining();
    if (rem > 0) throw new Error(`尝试次数过多，请 ${rem} 秒后再试`);
    const g = readGuard();
    if (Date.now() - g.lastTryAt < MIN_AUTH_GAP_MS) {
      throw new Error('操作过于频繁，请稍候再试');
    }
    writeGuard({ ...g, lastTryAt: Date.now() });
  }
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (enforceGuard) recordAuthFailure();
    const msg = String(data?.msg || data?.error_description || data?.message || '请求失败');
    if (res.status === 429 || /rate limit|over_request_rate_limit|too many/i.test(msg)) {
      throw new Error('请求过于频繁，已触发安全保护，请稍后再试');
    }
    if (/Invalid login credentials/i.test(msg)) throw new Error('邮箱或密码错误');
    if (/User already registered/i.test(msg)) throw new Error('该邮箱已注册，请直接登录');
    if (/Password should be at least/i.test(msg)) throw new Error('密码至少需要 6 位');
    if (/Email not confirmed/i.test(msg)) throw new Error('邮箱尚未验证，请先查收验证邮件');
    throw new Error(msg);
  }
  if (enforceGuard) clearAuthFailures();
  return data as Record<string, unknown>;
}

export async function cloudSignUp(email: string, password: string): Promise<CloudSession> {
  const data = await authFetch('/signup', { email, password }, true);
  if (!data.access_token) throw new Error('注册成功，请查收邮箱验证后登录');
  const session = parseSession(data);
  saveSession(session);
  return session;
}

export async function cloudSignIn(email: string, password: string): Promise<CloudSession> {
  const data = await authFetch('/token?grant_type=password', { email, password }, true);
  const session = parseSession(data);
  saveSession(session);
  return session;
}

export async function refreshSession(session: CloudSession): Promise<CloudSession> {
  if (Date.now() < session.expiresAt) return session;
  const data = await authFetch('/token?grant_type=refresh_token', { refresh_token: session.refreshToken });
  const next = parseSession(data);
  saveSession(next);
  return next;
}

export async function cloudUpload(
  session: CloudSession,
  payload: DataSet,
  profile?: CloudProfile,
): Promise<{ session: CloudSession; updatedAt: string }> {
  const s = await refreshSession(session);
  const updatedAt = new Date().toISOString();
  const bodyPayload = profile ? { ...payload, profile } : payload;
  const bodyStr = JSON.stringify({
    user_id: s.user.id,
    payload: bodyPayload,
    updated_at: updatedAt,
  });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ledger_backups?on_conflict=user_id`, {
    method: 'POST',
    // 小于 60KB 时启用 keepalive，切后台或关闭页面也能完成同步写入
    keepalive: bodyStr.length < 60_000,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${s.accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: bodyStr,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `云端保存失败 (${res.status})`);
  }
  return { session: s, updatedAt };
}

export async function cloudDownload(
  session: CloudSession,
): Promise<{ session: CloudSession; payload: DataSet | null; profile: CloudProfile | null; updatedAt: string | null }> {
  const s = await refreshSession(session);
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/ledger_backups?user_id=eq.${encodeURIComponent(s.user.id)}&select=payload,updated_at`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${s.accessToken}`,
      },
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `云端读取失败 (${res.status})`);
  }
  const rows = (await res.json()) as { payload?: DataSet & { profile?: CloudProfile }; updated_at?: string }[];
  if (!rows.length || !rows[0].payload) return { session: s, payload: null, profile: null, updatedAt: null };
  const { profile, ...dataOnly } = rows[0].payload;
  return { session: s, payload: dataOnly, profile: profile ?? null, updatedAt: rows[0].updated_at ?? null };
}

/** 删除当前账号在云端保存的全部账本备份数据（用于账号注销合规流程） */
export async function cloudDeleteBackup(session: CloudSession): Promise<void> {
  const s = await refreshSession(session);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ledger_backups?user_id=eq.${encodeURIComponent(s.user.id)}`, {
    method: 'DELETE',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${s.accessToken}`,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `云端数据删除失败 (${res.status})`);
  }
}

/** 合并本地与云端数据（按 id 去重，同 id 以云端为准或保留较新） */
export function mergeDataSets(local: DataSet, remote: DataSet): DataSet {
  const mergeList = <T extends { id: string }>(a: T[] = [], b: T[] = []) => {
    const m = new Map<string, T>();
    a.forEach((x) => m.set(x.id, x));
    b.forEach((x) => m.set(x.id, x));
    return [...m.values()];
  };
  return {
    ledgers: mergeList(local.ledgers, remote.ledgers),
    accounts: mergeList(local.accounts, remote.accounts),
    categories: mergeList(local.categories, remote.categories),
    transactions: mergeList(local.transactions, remote.transactions),
    budgets: mergeList(local.budgets, remote.budgets),
    recurring: mergeList(local.recurring, remote.recurring),
  };
}
