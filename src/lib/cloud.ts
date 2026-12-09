import type { DataSet } from './types';

const SUPABASE_URL = 'https://itsgnloghnylcayrjkyu.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Ja6Fdf4K-LfJb4ZYwvBd9A_R6acqvKX';

const SESSION_KEY = 'lumen.cloud.session';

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

async function authFetch(path: string, body: object) {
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
    const msg = String(data?.msg || data?.error_description || data?.message || '请求失败');
    if (/Invalid login credentials/i.test(msg)) throw new Error('邮箱或密码错误');
    if (/User already registered/i.test(msg)) throw new Error('该邮箱已注册，请直接登录');
    if (/Password should be at least/i.test(msg)) throw new Error('密码至少需要 6 位');
    if (/Email not confirmed/i.test(msg)) throw new Error('邮箱尚未验证，请先查收验证邮件');
    throw new Error(msg);
  }
  return data as Record<string, unknown>;
}

export async function cloudSignUp(email: string, password: string): Promise<CloudSession> {
  const data = await authFetch('/signup', { email, password });
  if (!data.access_token) throw new Error('注册成功，请查收邮箱验证后登录');
  const session = parseSession(data);
  saveSession(session);
  return session;
}

export async function cloudSignIn(email: string, password: string): Promise<CloudSession> {
  const data = await authFetch('/token?grant_type=password', { email, password });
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

export async function cloudUpload(session: CloudSession, payload: DataSet): Promise<{ session: CloudSession; updatedAt: string }> {
  const s = await refreshSession(session);
  const updatedAt = new Date().toISOString();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ledger_backups?on_conflict=user_id`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${s.accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({
      user_id: s.user.id,
      payload,
      updated_at: updatedAt,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `云端保存失败 (${res.status})`);
  }
  return { session: s, updatedAt };
}

export async function cloudDownload(
  session: CloudSession,
): Promise<{ session: CloudSession; payload: DataSet | null; updatedAt: string | null }> {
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
  const rows = (await res.json()) as { payload?: DataSet; updated_at?: string }[];
  if (!rows.length || !rows[0].payload) return { session: s, payload: null, updatedAt: null };
  return { session: s, payload: rows[0].payload, updatedAt: rows[0].updated_at ?? null };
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
