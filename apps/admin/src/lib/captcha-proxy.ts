import { NextResponse } from 'next/server';

import { publicEnv } from '@/lib/env';

const API_BASE = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');

// Лимиты и блокировка капчи считаются по IP клиента: без X-Forwarded-For все
// модераторы делили бы один счётчик ошибок. Статус, тело и Retry-After отдаём
// как есть — по ним виджет отличает «не совпало» от блокировки с отсчётом.
export async function proxyCaptcha(
  request: Request,
  path: '/auth/captcha' | '/auth/captcha/verify',
  init: { method?: 'GET' | 'POST'; body?: string } = {},
): Promise<NextResponse> {
  const headers = new Headers();
  if (init.body) headers.set('content-type', 'application/json');
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) headers.set('x-forwarded-for', forwardedFor);

  const upstream = await fetch(`${API_BASE}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body,
    cache: 'no-store',
  }).catch(() => null);
  if (!upstream) {
    return NextResponse.json(
      { type: 'about:blank', title: 'Bad Gateway', status: 502, detail: 'Капча недоступна.' },
      { status: 502, headers: { 'cache-control': 'no-store' } },
    );
  }

  const body: unknown = await upstream.json().catch(() => null);
  const responseHeaders = new Headers({ 'cache-control': 'no-store' });
  const retryAfter = upstream.headers.get('retry-after');
  if (retryAfter) responseHeaders.set('retry-after', retryAfter);
  return NextResponse.json(body, { status: upstream.status, headers: responseHeaders });
}
