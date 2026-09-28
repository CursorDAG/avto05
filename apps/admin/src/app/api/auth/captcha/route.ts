// Прокси челленджа слайдер-капчи: CaptchaWidget ходит на свой origin, поэтому
// админке на отдельном домене не нужен CORS к API (в prod CORS_ORIGIN не задан).
import { NextResponse } from 'next/server';

import { publicEnv } from '@/lib/env';

const API_BASE = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');

export async function GET() {
  const upstream = await fetch(`${API_BASE}/auth/captcha`, { cache: 'no-store' }).catch(() => null);
  if (!upstream || !upstream.ok) {
    return NextResponse.json(
      { type: 'about:blank', title: 'Bad Gateway', status: 502, detail: 'Капча недоступна.' },
      { status: 502 },
    );
  }
  const body: unknown = await upstream.json().catch(() => null);
  return NextResponse.json(body, { headers: { 'cache-control': 'no-store' } });
}
