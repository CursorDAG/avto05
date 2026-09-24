// Минимальные env для интеграционных тестов. Требуют поднятого Postgres+Redis
// (через infra/compose). Если не выставлены — берутся дефолты, тесты skip-нутся
// при первой попытке коннекта (см. lib/test-app.ts -> shouldSkipIntegration()).

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? 'silent';
process.env.WORKER_INLINE = '1';

process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'integration-test-jwt-secret-aaaaaaaaaaaaaaaa';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ?? 'integration-test-jwt-refresh-secret-bbbbbbbbbb';
process.env.JWT_ACCESS_TTL = process.env.JWT_ACCESS_TTL ?? '15m';
process.env.JWT_REFRESH_TTL = process.env.JWT_REFRESH_TTL ?? '30d';

process.env.AUTH_CAPTCHA_SECRET = process.env.AUTH_CAPTCHA_SECRET ?? 'integration-auth-captcha-secret-0123456789012345';
process.env.UNISENDER_GO_API_KEY = ''; // SMTP-адаптер по умолчанию (заменяется TestMailerAdapter)
process.env.GREEN_API_HOST = process.env.GREEN_API_HOST ?? 'http://localhost:3030';

process.env.DATABASE_URL =
  process.env.INTEGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://avto05:avto05@localhost:5432/avto05?schema=public';
process.env.REDIS_URL =
  process.env.INTEGRATION_REDIS_URL ?? process.env.REDIS_URL ?? 'redis://localhost:6379';

// [track-J]
process.env.YOOKASSA_SHOP_ID = process.env.YOOKASSA_SHOP_ID ?? '';
process.env.YOOKASSA_SECRET_KEY = process.env.YOOKASSA_SECRET_KEY ?? '';
process.env.YOOKASSA_WEBHOOK_SECRET =
  process.env.YOOKASSA_WEBHOOK_SECRET ?? 'integration-test-yookassa-webhook-secret';

// BullMQ Worker'ы при `app.close()` могут оставить pending blocking BLPOP
// вызовы; ioredis эмитит "Connection is closed" как unhandled rejection после
// teardown. Это не влияет на корректность тестов, но валит exit code vitest.
// Глушим только конкретное сообщение, остальное падает как обычно.
process.on('unhandledRejection', (reason) => {
  if (reason instanceof Error && reason.message === 'Connection is closed.') return;
  throw reason;
});
