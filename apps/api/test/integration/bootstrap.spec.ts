import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ChatGateway } from '../../src/modules/chat/chat.gateway.js';
import { ConversationsService } from '../../src/modules/conversations/conversations.service.js';
import { PiiDetectorService } from '../../src/modules/conversations/pii-detector.service.js';
// [track-H]
import { DevicesService } from '../../src/modules/devices/devices.service.js';
import { NotificationQueueRegistry } from '../../src/modules/notifications/notification-queues.module.js';
import { NotificationsService } from '../../src/modules/notifications/notifications.service.js';
import { TelegramLinkService } from '../../src/modules/notifications/telegram-link.service.js';

import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `bootstrap ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
  () => {
    let ctx: TestApp;

    beforeAll(async () => {
      ctx = await createTestApp();
    });

    afterAll(async () => {
      await ctx.close();
    });

    it('AppModule поднимается с ConversationsModule и ChatModule', () => {
      expect(ctx.app.get(ConversationsService)).toBeInstanceOf(ConversationsService);
      expect(ctx.app.get(ChatGateway)).toBeInstanceOf(ChatGateway);
      expect(ctx.app.get(PiiDetectorService)).toBeInstanceOf(PiiDetectorService);
    });

    it('GET /v1/conversations требует аутентификации', async () => {
      const res = await ctx.fastify.inject({ method: 'GET', url: '/v1/conversations' });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('POST /v1/conversations/start требует аутентификации', async () => {
      const res = await ctx.fastify.inject({
        method: 'POST',
        url: '/v1/conversations/start',
        payload: { listingId: 'nope' },
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('POST /v1/conversations/:id/messages требует аутентификации', async () => {
      const res = await ctx.fastify.inject({
        method: 'POST',
        url: '/v1/conversations/anything/messages',
        payload: { body: 'hi' },
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    it('POST /v1/conversations/:id/report требует аутентификации', async () => {
      const res = await ctx.fastify.inject({
        method: 'POST',
        url: '/v1/conversations/anything/report',
        payload: { reason: 'SPAM' },
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    // [track-H]
    it('NotificationsModule + DevicesModule поднимаются', () => {
      expect(ctx.app.get(NotificationsService)).toBeInstanceOf(NotificationsService);
      expect(ctx.app.get(NotificationQueueRegistry)).toBeInstanceOf(NotificationQueueRegistry);
      expect(ctx.app.get(TelegramLinkService)).toBeInstanceOf(TelegramLinkService);
      expect(ctx.app.get(DevicesService)).toBeInstanceOf(DevicesService);
    });

    // [track-H]
    it('Очереди уведомлений зарегистрированы под каноничными именами', () => {
      const reg = ctx.app.get(NotificationQueueRegistry);
      expect(reg.shape.events.name).toBe('notifications.events');
      expect(reg.shape.email.name).toBe('notifications.email');
      expect(reg.shape.whatsapp.name).toBe('notifications.whatsapp');
      expect(reg.shape.push.name).toBe('notifications.push');
      expect(reg.shape.telegram.name).toBe('notifications.telegram');
    });

    // [track-H]
    it('GET /v1/me/notification-preferences требует аутентификации', async () => {
      const res = await ctx.fastify.inject({ method: 'GET', url: '/v1/me/notification-preferences' });
      expect([401, 403]).toContain(res.statusCode);
    });

    // [track-H]
    it('POST /v1/me/devices требует аутентификации', async () => {
      const res = await ctx.fastify.inject({
        method: 'POST',
        url: '/v1/me/devices',
        payload: { platform: 'WEB', token: 'x' },
      });
      expect([401, 403]).toContain(res.statusCode);
    });

    // [track-H]
    it('GET /v1/notifications/web-push/public-key — public', async () => {
      const res = await ctx.fastify.inject({
        method: 'GET',
        url: '/v1/notifications/web-push/public-key',
      });
      expect(res.statusCode).toBe(200);
      const body = res.json() as { key: string };
      expect(typeof body.key).toBe('string');
    });
  },
);
