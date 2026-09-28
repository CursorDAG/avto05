// [track-G] Тонкий клиент API для чата. Все приватные эндпоинты требуют
// Bearer-токена; клиент получает access через /auth/refresh (refresh лежит
// в HttpOnly cookie) и держит его в памяти.

import { publicEnv } from '../env';

import { ApiError, type ProblemError } from './client';

let accessTokenCache: { token: string; expiresAt: number } | null = null;
// Чат на mount параллельно зовёт list/getOne/socket. Без single-flight каждый
// вызов ротирует один и тот же refresh-cookie, и API может принять повтор
// за reuse и отозвать все сессии пользователя.
let refreshInflight: Promise<string> | null = null;

interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

async function fetchAccessToken(): Promise<string> {
  if (accessTokenCache && accessTokenCache.expiresAt - Date.now() > 30_000) {
    return accessTokenCache.token;
  }
  if (!refreshInflight) {
    refreshInflight = refreshAccessToken().finally(() => {
      refreshInflight = null;
    });
  }
  return refreshInflight;
}

async function refreshAccessToken(): Promise<string> {
  const url = `${publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/auth/refresh`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as ProblemError;
    throw new ApiError({
      type: body?.type ?? '',
      title: body?.title ?? 'auth_required',
      status: res.status,
    });
  }
  const data = (await res.json()) as RefreshResult;
  accessTokenCache = {
    token: data.accessToken,
    expiresAt: Date.now() + Math.max(60_000, data.expiresIn * 1000),
  };
  return data.accessToken;
}

export function clearAccessToken(): void {
  accessTokenCache = null;
}

async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await fetchAccessToken();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-client': 'web',
    authorization: `Bearer ${token}`,
  };
  if (init.headers) {
    for (const [k, v] of Object.entries(init.headers)) {
      if (typeof v === 'string') headers[k] = v;
    }
  }
  const url = `${publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}${path}`;
  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const json = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const problem: ProblemError =
      typeof json === 'object' && json !== null && 'status' in json
        ? (json as ProblemError)
        : { type: '', title: res.statusText || 'request_failed', status: res.status };
    if (res.status === 401) clearAccessToken();
    throw new ApiError(problem);
  }
  return json as T;
}

export interface ConversationListItem {
  id: string;
  listingId: string;
  listingTitle: string;
  listingCoverUrl: string | null;
  buyerId: string;
  sellerId: string;
  counterpartName: string;
  counterpartAvatarUrl: string | null;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  closedAt: string | null;
  createdAt: string;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  authorId: string;
  body: string;
  attachmentUrls: string[];
  systemType: string | null;
  flaggedPii: boolean;
  readAt: string | null;
  createdAt: string;
}

interface PageOf<T> {
  items: T[];
  page: { nextCursor: string | null; limit: number };
}

export const conversationsApi = {
  list: (cursor?: string, limit = 20) =>
    authedFetch<PageOf<ConversationListItem>>(
      `/conversations?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  getOne: (id: string) =>
    authedFetch<ConversationListItem>(`/conversations/${encodeURIComponent(id)}`),
  listMessages: (id: string, cursor?: string, limit = 30) =>
    authedFetch<PageOf<ChatMessageItem>>(
      `/conversations/${encodeURIComponent(id)}/messages?limit=${limit}${
        cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''
      }`,
    ),
  send: (
    id: string,
    body: { body: string; attachmentUrls?: string[]; clientMessageId?: string },
  ) =>
    authedFetch<ChatMessageItem>(
      `/conversations/${encodeURIComponent(id)}/messages`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  markRead: (id: string) =>
    authedFetch<{ unreadCount: 0 }>(
      `/conversations/${encodeURIComponent(id)}/read`,
      { method: 'POST', body: JSON.stringify({}) },
    ),
  start: (listingId: string) =>
    authedFetch<{ conversationId: string; created: boolean }>(
      `/conversations/start`,
      { method: 'POST', body: JSON.stringify({ listingId }) },
    ),
  report: (
    id: string,
    body: { reason: string; comment?: string; messageId?: string },
  ) =>
    authedFetch<{ id: string; status: 'OPEN' }>(
      `/conversations/${encodeURIComponent(id)}/report`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
};

export async function getAccessTokenForSocket(): Promise<string> {
  return fetchAccessToken();
}
