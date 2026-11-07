import { NextResponse } from 'next/server';

import { apiFetch } from '@/lib/api-client';

export async function POST(): Promise<NextResponse> {
  const res = await apiFetch('/me/mfa/setup', { method: 'POST', json: {} });
  const body = await res.json().catch(() => ({ code: 'mfa_failed' }));
  return NextResponse.json(body, { status: res.status });
}
