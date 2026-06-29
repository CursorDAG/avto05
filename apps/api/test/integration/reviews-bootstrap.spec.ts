import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `reviews-module-bootstrap ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
  () => {
    let ctx: TestApp;

    beforeAll(async () => {
      ctx = await createTestApp();
    });

    afterAll(async () => {
      await ctx.close();
    });

    it('AppModule поднимается с ReviewsModule', () => {
      expect(ctx.app).toBeDefined();
    });

    it('GET /v1/users/{id}/reviews отвечает 404 для несуществующего пользователя', async () => {
      const res = await ctx.fastify.inject({
        method: 'GET',
        url: '/v1/users/nonexistent/reviews',
      });
      expect(res.statusCode).toBe(404);
    });

    it('POST /v1/users/{id}/reviews требует авторизации', async () => {
      const res = await ctx.fastify.inject({
        method: 'POST',
        url: '/v1/users/somebody/reviews',
        payload: { rating: 5, text: 'хорошо хорошо' },
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('GET /v1/mod/reviews требует авторизации модератора', async () => {
      const res = await ctx.fastify.inject({
        method: 'GET',
        url: '/v1/mod/reviews',
      });
      expect([401, 403]).toContain(res.statusCode);
    });
  },
);
