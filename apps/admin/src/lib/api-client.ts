// [phase-2.5 #2] JWT-мост admin↔API.
//
// apiFetch:
// 1) подмешивает Authorization: Bearer <accessToken> из admin-session cookie;
// 2) proactive refresh, если accessTokenExpiresAt истекает через <30s;
// 3) retry-on-401 один раз через upstream POST /auth/refresh;
// 4) in-memory mutex от race-condition при параллельных refresh
//    (несколько server-actions/RSC в одном RSC-флоу).
// 5) если refresh упал — clearSession + throw redirect('/login').
import { redirect } from 'next/navigation';

import { publicEnv } from './env';
import {
  clearSession,
  readSession,
  writeSession,
  type AdminSession,
} from './session';

const API_BASE = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');

// Окно proactive refresh: если accessToken истечёт в ближайшие 30s —
// освежаем заранее, чтобы избежать гарантированного 401.
const REFRESH_LEEWAY_MS = 30 * 1000;

let refreshInflight: Promise<AdminSession> | null = null;

interface RefreshResponseShape {
  accessToken: string;
  refreshToken: string;
  expiresIn?: number;
}

async function refreshSession(current: AdminSession): Promise<AdminSession> {
  if (refreshInflight) return refreshInflight;
  refreshInflight = (async (): Promise<AdminSession> => {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
      cache: 'no-store',
    }).catch(() => null);

    if (!res || !res.ok) {
      await clearSession();
      throw new ApiAuthError('refresh_failed');
    }

    const body = (await res.json().catch(() => null)) as RefreshResponseShape | null;
    if (!body || !body.accessToken || !body.refreshToken) {
      await clearSession();
      throw new ApiAuthError('refresh_invalid');
    }

    const ttlSec = body.expiresIn ?? 14 * 60;
    const next: AdminSession = {
      ...current,
      accessToken: body.accessToken,
      refreshToken: body.refreshToken,
      accessTokenExpiresAt: Date.now() + ttlSec * 1000,
    };
    await writeSession(next);
    return next;
  })();

  try {
    return await refreshInflight;
  } finally {
    refreshInflight = null;
  }
}

export class ApiAuthError extends Error {
  constructor(public readonly reason: 'no_session' | 'refresh_failed' | 'refresh_invalid') {
    super(`admin api auth error: ${reason}`);
    this.name = 'ApiAuthError';
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, 'headers' | 'body'> {
  headers?: Record<string, string>;
  body?: BodyInit | null | undefined;
  json?: unknown;
}

function buildHeaders(token: string, extra?: Record<string, string>, hasJsonBody = false) {
  const h: Record<string, string> = {
    accept: 'application/json',
    authorization: `Bearer ${token}`,
    ...(extra ?? {}),
  };
  if (hasJsonBody && !Object.keys(h).some((k) => k.toLowerCase() === 'content-type')) {
    h['content-type'] = 'application/json';
  }
  return h;
}

export async function apiFetch(path: string, options: ApiFetchOptions = {}): Promise<Response> {
  const url = path.startsWith('http') ? path : `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;

  let session = await readSession();
  if (!session) {
    redirect('/login');
  }

  if (session.accessTokenExpiresAt - Date.now() < REFRESH_LEEWAY_MS) {
    try {
      session = await refreshSession(session);
    } catch {
      redirect('/login');
    }
  }

  const { json, body, headers, ...rest } = options;
  const finalBody = json !== undefined ? JSON.stringify(json) : body ?? null;
  const init: RequestInit = {
    ...rest,
    cache: rest.cache ?? 'no-store',
    headers: buildHeaders(session.accessToken, headers, json !== undefined),
    body: finalBody,
  };

  let res = await fetch(url, init);
  if (res.status !== 401) return res;

  try {
    session = await refreshSession(session);
  } catch {
    redirect('/login');
  }

  res = await fetch(url, {
    ...init,
    headers: buildHeaders(session.accessToken, headers, json !== undefined),
  });
  if (res.status === 401) {
    await clearSession();
    redirect('/login');
  }
  return res;
}

export async function apiFetchJson<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const res = await apiFetch(path, options);
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`apiFetch ${path} failed ${res.status}: ${detail.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}
