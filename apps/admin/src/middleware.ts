import { NextResponse, type NextRequest } from 'next/server';

import { publicEnv, serverEnv } from './lib/env';
import {
  decodeSession,
  encodeSession,
  sessionCookieOptions,
  type AdminSession,
} from './lib/session-codec';

// Server Components не могут писать cookies: refresh внутри RSC (apiFetch)
// ротировал refresh-токен на API, но новая cookie не сохранялась — админа
// выкидывало на /login каждые JWT_ACCESS_TTL, а старый токен ловил reuse.
// Middleware — единственное место до рендера, где можно и обновить токены,
// и отдать их браузеру и текущему рендеру.

// Больше, чем 30s в apiFetch: после middleware RSC не нужно рефрешить самому.
const REFRESH_LEEWAY_MS = 60 * 1000;
const RECENT_TTL_MS = 30 * 1000;

const API_BASE = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');

interface RefreshResponseShape {
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
}

// Параллельные запросы (навигация + prefetch) приходят с одной и той же старой
// cookie. Повторный refresh тем же токеном API считает reuse и отзывает все
// сессии — поэтому один запрос на токен, результат переиспользуется недолго.
const inflight = new Map<string, Promise<AdminSession | null>>();
const recent = new Map<string, { at: number; session: AdminSession | null }>();

async function refresh(
  current: AdminSession,
  forwardedFor: string | null,
): Promise<AdminSession | null> {
  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
    },
    body: JSON.stringify({ refreshToken: current.refreshToken }),
    cache: 'no-store',
  }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as RefreshResponseShape | null;
  if (!body?.accessToken || !body.refreshToken) return null;
  const ttlSec = body.expiresIn ?? 14 * 60;
  return {
    ...current,
    accessToken: body.accessToken,
    refreshToken: body.refreshToken,
    accessTokenExpiresAt: Date.now() + ttlSec * 1000,
  };
}

function refreshOnce(
  current: AdminSession,
  forwardedFor: string | null,
): Promise<AdminSession | null> {
  const key = current.refreshToken;
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > RECENT_TTL_MS) recent.delete(k);
  const cached = recent.get(key);
  if (cached) return Promise.resolve(cached.session);
  const pending = inflight.get(key);
  if (pending) return pending;
  const promise = refresh(current, forwardedFor)
    .then((session) => {
      recent.set(key, { at: Date.now(), session });
      return session;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

export async function middleware(request: NextRequest) {
  const cookieName = serverEnv().ADMIN_SESSION_COOKIE;
  const session = await decodeSession(request.cookies.get(cookieName)?.value);
  if (!session || session.accessTokenExpiresAt - Date.now() > REFRESH_LEEWAY_MS) {
    return NextResponse.next();
  }

  const next = await refreshOnce(session, request.headers.get('x-forwarded-for'));
  if (next) {
    const value = await encodeSession(next);
    request.cookies.set(cookieName, value);
    const response = NextResponse.next({ request: { headers: request.headers } });
    response.cookies.set(cookieName, value, sessionCookieOptions());
    return response;
  }

  // Refresh отклонён — без cookie layout сам отправит на /login.
  request.cookies.delete(cookieName);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.delete(cookieName);
  return response;
}

export const config = {
  // /api/auth/* сами управляют сессией; статику и картинки не трогаем.
  matcher: [
    '/((?!api/auth|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|webp|avif|ico)$).*)',
  ],
};
