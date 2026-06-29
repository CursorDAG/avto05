// [track-D-phase3] Минимальные env для worker integration-тестов.
// Ожидается, что docker compose -f infra/compose/dev.yml up -d уже поднят
// (postgres:5433, redis:6379, meili:7700). Если нет — тест fail на первом
// ping; не скипается специально — hard failure заметнее в CI.

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? 'silent';

process.env.DATABASE_URL =
  process.env.INTEGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://avto05:avto05@localhost:5433/avto05?schema=public';
process.env.REDIS_URL =
  process.env.INTEGRATION_REDIS_URL ?? process.env.REDIS_URL ?? 'redis://localhost:6379';
process.env.MEILI_HOST = process.env.MEILI_HOST ?? 'http://127.0.0.1:7700';
process.env.MEILI_MASTER_KEY = process.env.MEILI_MASTER_KEY ?? 'masterKey-dev-change-me';
