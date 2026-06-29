import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    {
      type: 'https://avto05.ru/errors/not-implemented',
      title: 'telegram_auth_not_implemented',
      status: 501,
      code: 'TELEGRAM_AUTH_NOT_IMPLEMENTED',
      detail:
        'Endpoint POST /auth/telegram-login ещё не реализован в API. Mini App работает в публичном read-only режиме.',
    },
    {
      status: 501,
      headers: {
        'content-type': 'application/problem+json',
        'cache-control': 'no-store',
      },
    },
  );
}

export async function GET() {
  return new NextResponse(null, { status: 405, headers: { allow: 'POST' } });
}
