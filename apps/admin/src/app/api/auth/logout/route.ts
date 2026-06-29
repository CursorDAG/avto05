// [phase-2.5 #2] При logout зовём upstream /auth/logout, чтобы
// refreshToken был инвалидирован в RefreshTokenService на API. Сетевые
// ошибки игнорируем — локальная сессия чистится в любом случае.
import { NextResponse, type NextRequest } from 'next/server';

import { publicEnv } from '@/lib/env';
import { clearSession, readSession } from '@/lib/session';

const API_BASE = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (session) {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
      cache: 'no-store',
    }).catch(() => null);
  }
  await clearSession();
  return NextResponse.redirect(new URL('/login', request.url), 303);
}
