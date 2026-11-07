import { NextResponse } from 'next/server';

import { apiFetch } from '@/lib/api-client';

// BFF для страницы «Безопасность»: сессия админки живёт в HttpOnly-cookie,
// поэтому браузер не может ходить в API напрямую — проксируем через server-side.
export async function GET(): Promise<NextResponse> {
  const res = await apiFetch('/me/mfa');
  const body = await res.json().catch(() => ({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 }));
  return NextResponse.json(body, { status: res.status });
}
