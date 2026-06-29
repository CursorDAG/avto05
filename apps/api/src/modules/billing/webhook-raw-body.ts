import type { FastifyInstance } from 'fastify';

// Регистрирует replacement парсера application/json, который дополнительно
// сохраняет оригинальный текст тела в req.rawBody для путей webhook'ов
// (нужно для HMAC-валидации). Вызывается из apps/api/src/main.ts и из
// integration/lib/test-app.ts — иначе тестовый Fastify-инстанс будет
// без rawBody и webhook вернёт 400.
export function registerWebhookRawBody(fastify: FastifyInstance): void {
  // Идемпотентно: если уже зарегистрирован — снимаем и регистрируем заново.
  try {
    fastify.removeContentTypeParser('application/json');
  } catch {
    // парсера может не быть — это норма для свежего инстанса.
  }
  fastify.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (req, body, done) => {
      const text = typeof body === 'string' ? body : (body as Buffer).toString('utf8');
      if (req.url?.startsWith('/v1/billing/webhook/')) {
        (req as { rawBody?: string }).rawBody = text;
      }
      try {
        done(null, text.length === 0 ? {} : JSON.parse(text));
      } catch (err) {
        done(err as Error, undefined);
      }
    },
  );
}
