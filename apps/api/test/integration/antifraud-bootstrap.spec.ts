// [track-K] Bootstrap-integration: AppModule поднимается с AntifraudModule
// и admin/blacklist + admin/fraud-reports роутами. Проверяет:
// - DI: AntifraudModule провайдеры резолвятся
// - 401/403 на ручках без авторизации
//
// vitest.integration.config.ts уже использует unplugin-swc с
// decoratorMetadata=true (трек G), DI работает.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `antifraud-module-bootstrap ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
  () => {
    let ctx: TestApp;

    beforeAll(async () => {
      ctx = await createTestApp();
    });

    afterAll(async () => {
      await ctx.close();
    });

    it('AppModule поднимается с AntifraudModule', () => {
      expect(ctx.app).toBeDefined();
    });

    it('GET /v1/admin/blacklist требует авторизации', async () => {
      const res = await ctx.fastify.inject({
        method: 'GET',
        url: '/v1/admin/blacklist',
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('POST /v1/admin/blacklist требует авторизации', async () => {
      const res = await ctx.fastify.inject({
        method: 'POST',
        url: '/v1/admin/blacklist',
        payload: { type: 'EMAIL', value: 'a@b.c', reason: 'test' },
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('DELETE /v1/admin/blacklist/:id требует авторизации', async () => {
      const res = await ctx.fastify.inject({
        method: 'DELETE',
        url: '/v1/admin/blacklist/some-id',
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('GET /v1/admin/fraud-reports требует авторизации', async () => {
      const res = await ctx.fastify.inject({
        method: 'GET',
        url: '/v1/admin/fraud-reports',
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('POST /v1/admin/fraud-reports/:id/resolve требует авторизации', async () => {
      const res = await ctx.fastify.inject({
        method: 'POST',
        url: '/v1/admin/fraud-reports/some-id/resolve',
        payload: { status: 'RESOLVED' },
      });
      expect([401, 403]).toContain(res.statusCode);
    });
  },
);
