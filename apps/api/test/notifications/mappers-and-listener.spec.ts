// [phase-2.5 #3] Unit-тесты mapper'ов и единого NotificationsListener'а.
// Заменили отмершие legacy-adapters.spec.ts: адаптеры удалены вместе с
// BullMQ-очередями notification.new-review / notification.outbound и
// EventEmitter2-каналом chat.message.created.

import { describe, expect, it, vi } from 'vitest';

import {
  mapChatMessageToNotification,
  mapNewReviewToNotification,
  mapPaymentFailedToNotification,
  mapPaymentSuccessToNotification,
} from '../../src/modules/notifications/mappers.js';
import { NotificationsListener } from '../../src/modules/notifications/notifications.listener.js';

describe('mapChatMessageToNotification', () => {
  it('создаёт NEW_MESSAGE на recipientId с предпросмотром body', () => {
    const ev = mapChatMessageToNotification({
      conversationId: 'c1',
      messageId: 'm1',
      senderId: 's1',
      recipientId: 'r1',
      body: 'Здравствуйте, готов посмотреть авто завтра',
      createdAt: '2026-05-01T10:00:00.000Z',
      flaggedPii: false,
    });
    expect(ev.type).toBe('NEW_MESSAGE');
    expect(ev.userId).toBe('r1');
    expect(ev.body).toContain('готов');
    expect(ev.meta.url).toBe('/messages/c1');
    expect(ev.meta.flaggedPii).toBe(false);
    expect(ev.dedupeKey).toBe('chat-msg-m1');
  });

  it('обрезает длинный body до 140 символов + ellipsis', () => {
    const ev = mapChatMessageToNotification({
      conversationId: 'c1',
      messageId: 'm2',
      senderId: 's1',
      recipientId: 'r1',
      body: 'A'.repeat(500),
      createdAt: '2026-05-01T10:00:00.000Z',
      flaggedPii: true,
    });
    expect(ev.body.length).toBeLessThanOrEqual(141);
    expect(ev.body.endsWith('…')).toBe(true);
    expect(ev.meta.flaggedPii).toBe(true);
  });
});

describe('mapNewReviewToNotification', () => {
  it('создаёт NEW_REVIEW на targetUserId с правильным dedupeKey', () => {
    const ev = mapNewReviewToNotification({
      reviewId: 'rev1',
      authorId: 'a1',
      authorName: 'Иван',
      targetUserId: 'target1',
      rating: 5,
      type: 'BUYER_TO_SELLER',
      conversationId: 'c5',
      createdAt: '2026-05-01T10:00:00.000Z',
    });
    expect(ev.type).toBe('NEW_REVIEW');
    expect(ev.userId).toBe('target1');
    expect(ev.title).toContain('★★★★★');
    expect(ev.body).toContain('Иван');
    expect(ev.meta.conversationId).toBe('c5');
    expect(ev.dedupeKey).toBe('review-new-rev1');
  });

  it('rating клиппится в [1..5] для отображения звёзд', () => {
    expect(
      mapNewReviewToNotification({
        reviewId: 'r2',
        authorId: 'a',
        authorName: 'X',
        targetUserId: 't',
        rating: 0,
        type: 'SELLER_TO_BUYER',
        createdAt: '2026-05-01T10:00:00.000Z',
      }).title,
    ).toContain('★');
    expect(
      mapNewReviewToNotification({
        reviewId: 'r3',
        authorId: 'a',
        authorName: 'X',
        targetUserId: 't',
        rating: 999,
        type: 'SELLER_TO_BUYER',
        createdAt: '2026-05-01T10:00:00.000Z',
      }).title.match(/★/g)?.length,
    ).toBe(5);
  });

  it('Без conversationId — поле в meta отсутствует', () => {
    const ev = mapNewReviewToNotification({
      reviewId: 'r4',
      authorId: 'a',
      authorName: 'X',
      targetUserId: 't',
      rating: 3,
      type: 'BUYER_TO_SELLER',
      createdAt: '2026-05-01T10:00:00.000Z',
    });
    expect('conversationId' in ev.meta).toBe(false);
  });
});

describe('mapPaymentSuccess / mapPaymentFailed', () => {
  it('payment-success → PAYMENT_SUCCESS с суммой и тарифом в body', () => {
    const ev = mapPaymentSuccessToNotification({
      orderId: 'o1',
      userId: 'u1',
      amountRub: 500,
      tariffCode: 'TOP_7',
    });
    expect(ev.type).toBe('PAYMENT_SUCCESS');
    expect(ev.userId).toBe('u1');
    expect(ev.body).toContain('500');
    expect(ev.body).toContain('TOP_7');
    expect(ev.dedupeKey).toBe('billing-success-o1');
    expect(ev.meta.url).toBe('/me/orders/o1');
  });

  it('payment-failed → ORDER_FAILED с reason в body', () => {
    const ev = mapPaymentFailedToNotification({
      orderId: 'o2',
      userId: 'u1',
      reason: 'yookassa:canceled',
    });
    expect(ev.type).toBe('ORDER_FAILED');
    expect(ev.body).toContain('yookassa:canceled');
    expect(ev.dedupeKey).toBe('billing-failed-o2');
  });
});

describe('NotificationsListener.handle', () => {
  function makeListener() {
    const producer = { publish: vi.fn(async () => undefined) } as never;
    return {
      producer: producer as { publish: ReturnType<typeof vi.fn> },
      listener: new NotificationsListener(producer),
    };
  }

  it('routes chat.message.created → NEW_MESSAGE', async () => {
    const { listener, producer } = makeListener();
    await listener.handle({
      type: 'chat.message.created',
      payload: {
        conversationId: 'c1',
        messageId: 'm1',
        senderId: 's1',
        recipientId: 'r1',
        body: 'hi',
        createdAt: '2026-05-01T10:00:00.000Z',
        flaggedPii: false,
      },
    });
    expect(producer.publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'NEW_MESSAGE', userId: 'r1' }),
    );
  });

  it('routes review.created → NEW_REVIEW', async () => {
    const { listener, producer } = makeListener();
    await listener.handle({
      type: 'review.created',
      payload: {
        reviewId: 'rev1',
        authorId: 'a1',
        authorName: 'Иван',
        targetUserId: 't1',
        rating: 5,
        type: 'BUYER_TO_SELLER',
        createdAt: '2026-05-01T10:00:00.000Z',
      },
    });
    expect(producer.publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'NEW_REVIEW', userId: 't1' }),
    );
  });

  it('routes billing.payment-success → PAYMENT_SUCCESS', async () => {
    const { listener, producer } = makeListener();
    await listener.handle({
      type: 'billing.payment-success',
      payload: { orderId: 'o1', userId: 'u1', amountRub: 100, tariffCode: 'BOOST' },
    });
    expect(producer.publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PAYMENT_SUCCESS', userId: 'u1' }),
    );
  });

  it('routes billing.payment-failed → ORDER_FAILED', async () => {
    const { listener, producer } = makeListener();
    await listener.handle({
      type: 'billing.payment-failed',
      payload: { orderId: 'o2', userId: 'u1', reason: 'declined' },
    });
    expect(producer.publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ORDER_FAILED', userId: 'u1' }),
    );
  });
});
