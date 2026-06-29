import { describe, expect, it } from 'vitest';

import {
  computePromotionEffect,
  mergePromotion,
  shouldOverride,
} from '../promotion.calc.js';

const baseTime = new Date('2026-05-01T12:00:00.000Z');

describe('computePromotionEffect', () => {
  it('BOOST использует promotionDays из features', () => {
    const e = computePromotionEffect(
      { kind: 'BOOST', promotionDays: 3 },
      null,
      baseTime,
    );
    expect(e?.promotionType).toBe('BOOST');
    expect(e?.promotedUntil.toISOString()).toBe('2026-05-04T12:00:00.000Z');
  });

  it('BOOST падает на дефолт 1 день, если ни в features, ни в durationDays нет значения', () => {
    const e = computePromotionEffect({ kind: 'BOOST' }, null, baseTime);
    expect(e?.promotedUntil.toISOString()).toBe('2026-05-02T12:00:00.000Z');
  });

  it('TOP требует длительность; берёт tariff.durationDays если features.promotionDays отсутствует', () => {
    const e = computePromotionEffect({ kind: 'TOP' }, 7, baseTime);
    expect(e?.promotionType).toBe('TOP');
    expect(e?.promotedUntil.toISOString()).toBe('2026-05-08T12:00:00.000Z');
  });

  it('TOP без длительности — кидает ошибку', () => {
    expect(() => computePromotionEffect({ kind: 'TOP' }, null, baseTime)).toThrow();
  });

  it('PREMIUM считает длительность из promotionDays', () => {
    const e = computePromotionEffect(
      { kind: 'PREMIUM', promotionDays: 14 },
      30,
      baseTime,
    );
    expect(e?.promotionType).toBe('PREMIUM');
    expect(e?.promotedUntil.toISOString()).toBe('2026-05-15T12:00:00.000Z');
  });

  it('DEALER не имеет promotion-эффекта', () => {
    const e = computePromotionEffect(
      { kind: 'DEALER', dealer: { activeListingsLimit: 50, premiumPerMonth: 10 } },
      30,
      baseTime,
    );
    expect(e).toBeNull();
  });
});

describe('shouldOverride / mergePromotion', () => {
  const top = computePromotionEffect({ kind: 'TOP', promotionDays: 7 }, null, baseTime)!;
  const premium = computePromotionEffect(
    { kind: 'PREMIUM', promotionDays: 7 },
    null,
    baseTime,
  )!;
  const boost = computePromotionEffect({ kind: 'BOOST', promotionDays: 1 }, null, baseTime)!;

  it('пустое текущее → всегда override', () => {
    expect(
      shouldOverride({ promotionType: null, promotedUntil: null }, boost, baseTime),
    ).toBe(true);
  });

  it('PREMIUM поверх TOP → override (приоритет выше)', () => {
    expect(
      shouldOverride(
        { promotionType: 'TOP', promotedUntil: top.promotedUntil },
        premium,
        baseTime,
      ),
    ).toBe(true);
  });

  it('BOOST поверх PREMIUM (активного) → не override (приоритет ниже)', () => {
    expect(
      shouldOverride(
        { promotionType: 'PREMIUM', promotedUntil: premium.promotedUntil },
        boost,
        baseTime,
      ),
    ).toBe(false);
  });

  it('тот же уровень → продление: новая дата = текущая + delta', () => {
    const merged = mergePromotion(
      { promotionType: 'TOP', promotedUntil: top.promotedUntil },
      computePromotionEffect({ kind: 'TOP', promotionDays: 3 }, null, baseTime)!,
      baseTime,
    );
    expect(merged.promotionType).toBe('TOP');
    // 7 дней (текущее) + 3 дня (новое) = 10 дней.
    expect(merged.promotedUntil.toISOString()).toBe('2026-05-11T12:00:00.000Z');
  });

  it('просроченное текущее → override независимо от приоритета', () => {
    const past = new Date(baseTime.getTime() - 24 * 3600 * 1000);
    expect(
      shouldOverride(
        { promotionType: 'PREMIUM', promotedUntil: past },
        boost,
        baseTime,
      ),
    ).toBe(true);
  });
});
