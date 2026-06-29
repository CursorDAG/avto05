// [track-W14] Integration tests for dealer-profile API.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { bearer, http } from './lib/http.js';
import { registerAndVerify } from './lib/helpers.js';
import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `dealer-profile-api ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
  () => {
    let ctx: TestApp;

    beforeAll(async () => {
      ctx = await createTestApp();
    });

    afterAll(async () => {
      await ctx.close();
    });

    beforeEach(async () => {
      await ctx.resetDb();
      await ctx.resetRedis();
    });

    async function makeDealer(): Promise<{ accessToken: string; userId: string }> {
      const u = await registerAndVerify(ctx);
      await ctx.prisma.dealerProfile.create({
        data: {
          ownerUserId: u.userId,
          companyName: 'Test Dealer',
          inn: '7707083893',
          legalAddress: 'г. Махачкала',
          contactPhone: '+79280000001',
          contactEmail: 'dealer@test.local',
          status: 'ACTIVE',
          type: 'DEALERSHIP',
        },
      });
      await ctx.prisma.user.update({
        where: { id: u.userId },
        data: { isDealer: true },
      });
      return { accessToken: u.accessToken, userId: u.userId };
    }

    it('PATCH /v1/me/dealer-profile меняет тип', async () => {
      const dealer = await makeDealer();
      const res = await http(ctx.fastify, 'PATCH', '/v1/me/dealer-profile', {
        body: { type: 'DISMANTLING' },
        headers: bearer(dealer.accessToken),
      });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ type: 'DISMANTLING' });

      const db = await ctx.prisma.dealerProfile.findUnique({
        where: { ownerUserId: dealer.userId },
        select: { type: true },
      });
      expect(db?.type).toBe('DISMANTLING');
    });

    it('PATCH /v1/me/dealer-profile отвергает SERVICE_STATION (V2)', async () => {
      const dealer = await makeDealer();
      const res = await http(ctx.fastify, 'PATCH', '/v1/me/dealer-profile', {
        body: { type: 'SERVICE_STATION' },
        headers: bearer(dealer.accessToken),
      });
      expect([400, 422]).toContain(res.status);
    });

    it('PATCH /v1/me/dealer-profile отвергает не-дилера 403', async () => {
      const u = await registerAndVerify(ctx);
      const res = await http(ctx.fastify, 'PATCH', '/v1/me/dealer-profile', {
        body: { type: 'DISMANTLING' },
        headers: bearer(u.accessToken),
      });
      expect(res.status).toBe(403);
    });

    it('PATCH /v1/me/dealer-profile без auth → 401', async () => {
      const res = await http(ctx.fastify, 'PATCH', '/v1/me/dealer-profile', {
        body: { type: 'DISMANTLING' },
      });
      expect(res.status).toBe(401);
    });

    it('GET /v1/dealers?type=DISMANTLING фильтрует по типу', async () => {
      const dealer = await makeDealer();
      // переключаем тип
      await http(ctx.fastify, 'PATCH', '/v1/me/dealer-profile', {
        body: { type: 'DISMANTLING' },
        headers: bearer(dealer.accessToken),
      });

      const res = await http<{ items: Array<{ userId: string; type: string }> }>(
        ctx.fastify,
        'GET',
        '/v1/dealers',
        { query: { type: 'DISMANTLING' } },
      );
      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThan(0);
      expect(res.body.items.every((d) => d.type === 'DISMANTLING')).toBe(true);
      expect(res.body.items.find((d) => d.userId === dealer.userId)).toBeDefined();
    });

    it('GET /v1/dealers без фильтра возвращает page meta', async () => {
      const res = await http<{
        items: unknown[];
        page: { nextCursor: string | null; limit: number };
      }>(ctx.fastify, 'GET', '/v1/dealers', {});
      expect(res.status).toBe(200);
      expect(res.body.page).toBeDefined();
      expect(typeof res.body.page.limit).toBe('number');
    });

    it('GET /v1/dealers limit > 100 → 422', async () => {
      const res = await http(ctx.fastify, 'GET', '/v1/dealers', {
        query: { limit: '500' },
      });
      expect([400, 422]).toContain(res.status);
    });
  },
);
