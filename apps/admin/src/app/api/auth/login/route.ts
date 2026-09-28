import type { UserRole } from '@avto05/types';
import { NextResponse } from 'next/server';
import { z } from 'zod';


import { publicEnv } from '@/lib/env';
import { writeSession } from '@/lib/session';

const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  captchaToken: z.string().min(1),
  captchaValue: z.number().int().min(0).max(100),
});

const ApiLoginResponseSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.string(),
    role: z.string(),
  }),
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().optional(),
});

const ALLOWED: ReadonlyArray<UserRole> = ['MODERATOR', 'ADMIN', 'SUPERADMIN'];

export async function POST(request: Request) {
  const json: unknown = await request.json().catch(() => null);
  const parsed = LoginRequestSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { type: 'about:blank', title: 'Bad Request', status: 400, detail: 'Invalid email or password' },
      { status: 400 },
    );
  }

  // Без проброса X-Forwarded-For API видит один IP admin-сервера, и лимит входа
  // (5/час на IP) становится общим для всех модераторов.
  const forwardedFor = request.headers.get('x-forwarded-for');
  const upstream = await fetch(`${publicEnv.NEXT_PUBLIC_API_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
    },
    body: JSON.stringify(parsed.data),
    cache: 'no-store',
  }).catch(() => null);

  if (!upstream) {
    return NextResponse.json(
      {
        type: 'about:blank',
        title: 'Bad Gateway',
        status: 502,
        detail: 'API недоступен. Проверьте, что NestJS поднят на ' + publicEnv.NEXT_PUBLIC_API_URL,
      },
      { status: 502 },
    );
  }

  if (upstream.status === 501) {
    return NextResponse.json(
      {
        type: 'about:blank',
        title: 'Not Implemented',
        status: 501,
        detail:
          'Auth-эндпоинты будут реализованы в треке A (фаза 1). Сейчас вход в админку невозможен.',
      },
      { status: 501 },
    );
  }

  if (!upstream.ok) {
    // Человекочитаемый текст API кладёт в title; detail — технический
    // (например retry-after у 429), показывать его нельзя.
    const body = (await upstream.json().catch(() => null)) as { title?: string } | null;
    return NextResponse.json(
      {
        type: 'about:blank',
        title: 'Unauthorized',
        status: upstream.status,
        detail: body?.title ?? 'Не удалось войти.',
      },
      { status: upstream.status },
    );
  }

  const body: unknown = await upstream.json().catch(() => null);
  const parsedBody = ApiLoginResponseSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        type: 'about:blank',
        title: 'Bad Gateway',
        status: 502,
        detail: 'Невалидный ответ API на /auth/login.',
      },
      { status: 502 },
    );
  }

  const { user, accessToken, refreshToken, expiresIn } = parsedBody.data;
  if (!ALLOWED.includes(user.role as UserRole)) {
    return NextResponse.json(
      {
        type: 'about:blank',
        title: 'Forbidden',
        status: 403,
        detail: 'У пользователя нет роли модератора или администратора.',
      },
      { status: 403 },
    );
  }

  // [phase-2.5 #2] expiresIn обычно в секундах. Если API не вернул — берём
  // консервативные 14 минут (короче 15-минутного дефолта access TTL).
  const ttlSec = expiresIn ?? 14 * 60;
  await writeSession({
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
    issuedAt: Date.now(),
    accessToken,
    refreshToken,
    accessTokenExpiresAt: Date.now() + ttlSec * 1000,
  });

  return NextResponse.json({ ok: true });
}
