import { NextResponse } from 'next/server';

import { apiFetch } from '@/lib/api-client';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const res = await apiFetch('/me/mfa/disable', { method: 'POST', json: body ?? {} });
  const payload = await res.json().catch(() => ({ code: 'mfa_failed' }));
  return NextResponse.json(payload, { status: res.status });
}
