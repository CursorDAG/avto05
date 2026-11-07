import { setSessionMarker } from '../auth/session-marker';
import { publicEnv } from '../env';

import { clearAccessToken, getAccessToken, setAccessToken } from './token-store';

export interface ProblemError {
  type: string;
  title: string;
  status: number;
  code?: string;
  detail?: string;
  errors?: Array<{ path: string; code: string; message: string }>;
}

export class ApiError extends Error {
  constructor(public readonly problem: ProblemError) {
    super(problem.title);
    this.name = 'ApiError';
  }
  get code(): string | undefined {
    return this.problem.code;
  }
  get status(): number {
    return this.problem.status;
  }
}

export interface ApiOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
}

let refreshInflight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInflight) return refreshInflight;
  const url = `${publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/auth/refresh`;
  refreshInflight = fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', 'x-client': 'web' },
    body: '{}',
  })
    .then(async (res) => {
      if (!res.ok) {
        clearAccessToken();
        return null;
      }
      const json = (await res.json()) as RefreshResponse;
      if (json?.accessToken) {
        setAccessToken(json.accessToken);
        // Сессия восстановлена по cookie — маркер нужен, чтобы вкладка знала
        // о silent-логине после перезагрузки.
        setSessionMarker();
        return json.accessToken;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      refreshInflight = null;
    });
  return refreshInflight;
}

function buildHeaders(
  init: RequestInit & ApiOptions,
  token: string | null,
): Record<string, string> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'content-type': 'application/json' }),
    'x-client': 'web',
  };
  if (token) headers.authorization = `Bearer ${token}`;
  if (init.headers) {
    for (const [k, v] of Object.entries(init.headers)) {
      if (typeof v === 'string') headers[k] = v;
    }
  }
  return headers;
}

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit & ApiOptions = {},
): Promise<T> {
  const url = `${publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}${path}`;
  const skipRefresh =
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/refresh');

  let token = getAccessToken();
  let res = await fetch(url, {
    ...init,
    headers: buildHeaders(init, token),
    credentials: 'include',
  });

  if (res.status === 401 && !skipRefresh) {
    const fresh = await refreshAccessToken();
    if (fresh) {
      token = fresh;
      res = await fetch(url, {
        ...init,
        headers: buildHeaders(init, token),
        credentials: 'include',
      });
    }
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const json = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const problem: ProblemError =
      typeof json === 'object' && json !== null && 'status' in json
        ? (json as ProblemError)
        : { type: '', title: res.statusText || 'request_failed', status: res.status };
    throw new ApiError(problem);
  }
  return json as T;
}
