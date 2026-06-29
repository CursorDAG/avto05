import type { UserRole } from '@avto05/types';
import { NextResponse } from 'next/server';
import { z } from 'zod';


import { publicEnv } from '@/lib/env';
import { writeSession } from '@/lib/session';

const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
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

  const upstream = await fetch(`${publicEnv.NEXT_PUBLIC_API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: parsed.data.email,
      password: parsed.data.password,
      // [phase-2.5 #2] API LoginRequest требует captchaToken; в dev
      // YANDEX_CAPTCHA_SECRET пустой и валидация скипается. В prod
      // потребуется поднять капчу в admin-форме отдельно.
      captchaToken: 'admin-app',
    }),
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
    const body = (await upstream.json().catch(() => null)) as { detail?: string } | null;
    return NextResponse.json(
      {
        type: 'about:blank',
        title: 'Unauthorized',
        status: upstream.status,
        detail: body?.detail ?? 'Неверный логин или пароль.',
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
