// [track-H] Юнит-тесты на routing-логику: какие каналы выбираются под разные комбинации
// preferences и пользовательского контекста (verifiedPhone, web push subscription).

import { describe, expect, it } from 'vitest';

import {
  resolveChannels,
  type NotificationPreferenceLike,
} from '../../src/modules/notifications/routing.js';

const basePref: NotificationPreferenceLike = {
  email: true,
  push: true,
  sms: false,
  telegram: false,
  channels: {},
  telegramChatId: null,
};

describe('resolveChannels', () => {
  it('NEW_MESSAGE: дефолтная матрица — email + push (если есть подписка)', () => {
    const r = resolveChannels({
      eventType: 'NEW_MESSAGE',
      preference: basePref,
      ctx: { hasVerifiedPhone: false, hasWebPushSubscription: true },
    });
    expect(r).toEqual({ email: true, push: true, telegram: false, whatsapp: false });
  });

  it('PUSH не отправляется, если у юзера нет подписки', () => {
    const r = resolveChannels({
      eventType: 'NEW_MESSAGE',
      preference: basePref,
      ctx: { hasVerifiedPhone: false, hasWebPushSubscription: false },
    });
    expect(r.push).toBe(false);
  });

  it('TELEGRAM требует master switch + chatId + событие в матрице', () => {
    const r = resolveChannels({
      eventType: 'NEW_MESSAGE',
      preference: { ...basePref, telegram: true, telegramChatId: '12345' },
      ctx: { hasVerifiedPhone: false, hasWebPushSubscription: false },
    });
    expect(r.telegram).toBe(true);
  });

  it('TELEGRAM выключен, если master=false, даже при chatId', () => {
    const r = resolveChannels({
      eventType: 'NEW_MESSAGE',
      preference: { ...basePref, telegram: false, telegramChatId: '12345' },
      ctx: { hasVerifiedPhone: false, hasWebPushSubscription: false },
    });
    expect(r.telegram).toBe(false);
  });

  it('WHATSAPP только для критичных событий и при verifiedPhone', () => {
    const ctx = { hasVerifiedPhone: true, hasWebPushSubscription: false };
    expect(
      resolveChannels({ eventType: 'NEW_RESPONSE', preference: basePref, ctx }).whatsapp,
    ).toBe(true);
    expect(
      resolveChannels({ eventType: 'PAYMENT_SUCCESS', preference: basePref, ctx }).whatsapp,
    ).toBe(true);
    expect(
      resolveChannels({ eventType: 'NEW_MESSAGE', preference: basePref, ctx }).whatsapp,
    ).toBe(false);
    expect(
      resolveChannels({
        eventType: 'NEW_RESPONSE',
        preference: basePref,
        ctx: { hasVerifiedPhone: false, hasWebPushSubscription: false },
      }).whatsapp,
    ).toBe(false);
  });

  it('Сохранённая матрица переопределяет дефолт (off для конкретного события)', () => {
    const r = resolveChannels({
      eventType: 'NEW_MESSAGE',
      preference: {
        ...basePref,
        channels: { EMAIL: { NEW_MESSAGE: false } },
      },
      ctx: { hasVerifiedPhone: false, hasWebPushSubscription: true },
    });
    expect(r.email).toBe(false);
    // PUSH не отключён — остаётся как дефолт
    expect(r.push).toBe(true);
  });

  it('Master email=false → email никогда не отправляется', () => {
    const r = resolveChannels({
      eventType: 'LISTING_APPROVED',
      preference: { ...basePref, email: false },
      ctx: { hasVerifiedPhone: false, hasWebPushSubscription: false },
    });
    expect(r.email).toBe(false);
  });
});
