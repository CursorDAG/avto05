// [contract-change 2026-10-31] Доменная логика продвижений живёт в
// @avto05/validators; воркер использует её через тонкий re-export
// promotion.calc.ts — тест проверяет именно эту точку входа (единый код
// для API и воркера).

import { describe, expect, it } from 'vitest';

import {
  PROMOTION_RANK,
  activePromotions,
  computePromotionEffect,
  mergePromotions,
  promotionRank,
} from '../promotion.calc.js';

const baseTime = new Date('2026-05-01T12:00:00.000Z');
const iso = (date: Date): string => date.toISOString();

describe('computePromotionEffect', () => {
  it('BOOST использует promotionDays из features', () => {
    const e = computePromotionEffect({ kind: 'BOOST', promotionDays: 3 }, null, baseTime);
    expect(e?.type).toBe('BOOST');
    expect(iso(e!.until)).toBe('2026-05-04T12:00:00.000Z');
  });

  it('BOOST падает на дефолт 1 день, если ни в features, ни в durationDays нет значения', () => {
    const e = computePromotionEffect({ kind: 'BOOST' }, null, baseTime);
    expect(iso(e!.until)).toBe('2026-05-02T12:00:00.000Z');
  });

  it('TOP требует длительность; берёт tariff.durationDays если features.promotionDays отсутствует', () => {
    const e = computePromotionEffect({ kind: 'TOP' }, 7, baseTime);
    expect(e?.type).toBe('TOP');
    expect(iso(e!.until)).toBe('2026-05-08T12:00:00.000Z');
  });

  it('TOP без длительности — кидает ошибку', () => {
    expect(() => computePromotionEffect({ kind: 'TOP' }, null, baseTime)).toThrow();
  });

  it('PREMIUM считает длительность из promotionDays', () => {
    const e = computePromotionEffect({ kind: 'PREMIUM', promotionDays: 14 }, 30, baseTime);
    expect(e?.type).toBe('PREMIUM');
    expect(iso(e!.until)).toBe('2026-05-15T12:00:00.000Z');
  });

  it('URGENT даёт отдельный тип «Срочно» (не перекрывает другие типы)', () => {
    const e = computePromotionEffect({ kind: 'URGENT', promotionDays: 3 }, null, baseTime);
    expect(e?.type).toBe('URGENT');
    expect(iso(e!.until)).toBe('2026-05-04T12:00:00.000Z');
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

describe('mergePromotions', () => {
  const top7 = computePromotionEffect({ kind: 'TOP', promotionDays: 7 }, null, baseTime)!;
  const top3 = computePromotionEffect({ kind: 'TOP', promotionDays: 3 }, null, baseTime)!;
  const urgent3 = computePromotionEffect({ kind: 'URGENT', promotionDays: 3 }, null, baseTime)!;
  const boost1 = computePromotionEffect({ kind: 'BOOST', promotionDays: 1 }, null, baseTime)!;

  it('пустой набор → просто новый тип', () => {
    expect(mergePromotions([], boost1, baseTime)).toEqual([{ type: 'BOOST', until: boost1.until }]);
  });

  it('TOP и URGENT независимы: второй тип добавляется, срок первого не меняется', () => {
    const merged = mergePromotions([{ type: 'TOP', until: top7.until }], urgent3, baseTime);
    expect(merged.map((promotion) => promotion.type)).toEqual(['URGENT', 'TOP']);
    expect(iso(merged.find((p) => p.type === 'TOP')!.until)).toBe('2026-05-08T12:00:00.000Z');
    expect(iso(merged.find((p) => p.type === 'URGENT')!.until)).toBe('2026-05-04T12:00:00.000Z');
  });

  it('порядок применения не важен: TOP→URGENT и URGENT→TOP дают одинаковый набор', () => {
    const topFirst = mergePromotions([{ type: 'TOP', until: top7.until }], urgent3, baseTime);
    const urgentFirst = mergePromotions([{ type: 'URGENT', until: urgent3.until }], top7, baseTime);
    expect(urgentFirst).toEqual(topFirst);
  });

  it('повторный тот же тип продлевает: остаток + длительность эффекта', () => {
    const merged = mergePromotions([{ type: 'TOP', until: top7.until }], top3, baseTime);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.type).toBe('TOP');
    // 7 дней текущего остатка + 3 дня нового эффекта = 10 дней.
    expect(iso(merged[0]!.until)).toBe('2026-05-11T12:00:00.000Z');
  });

  it('повторный тот же тип не влияет на другие активные типы', () => {
    const current = [
      { type: 'URGENT' as const, until: urgent3.until },
      { type: 'TOP' as const, until: top7.until },
    ];
    const merged = mergePromotions(current, top3, baseTime);
    expect(merged.map((p) => p.type)).toEqual(['URGENT', 'TOP']);
    expect(iso(merged.find((p) => p.type === 'URGENT')!.until)).toBe('2026-05-04T12:00:00.000Z');
    expect(iso(merged.find((p) => p.type === 'TOP')!.until)).toBe('2026-05-11T12:00:00.000Z');
  });

  it('истёкшие записи отбрасываются и не мешают новому типу', () => {
    const merged = mergePromotions(
      [{ type: 'TOP', until: new Date('2026-04-01T12:00:00.000Z') }],
      urgent3,
      baseTime,
    );
    expect(merged.map((p) => p.type)).toEqual(['URGENT']);
    expect(iso(merged[0]!.until)).toBe('2026-05-04T12:00:00.000Z');
  });
});

describe('activePromotions / promotionRank / PROMOTION_RANK', () => {
  const top = computePromotionEffect({ kind: 'TOP', promotionDays: 7 }, null, baseTime)!;
  const urgent = computePromotionEffect({ kind: 'URGENT', promotionDays: 3 }, null, baseTime)!;
  const expiredBoost = {
    type: 'BOOST' as const,
    until: new Date('2026-04-01T12:00:00.000Z'),
  };

  it('activePromotions режет истёкшие и сортирует по весу (сильное первым)', () => {
    const active = activePromotions(
      [{ type: 'TOP', until: top.until }, expiredBoost, { type: 'URGENT', until: urgent.until }],
      baseTime,
    );
    expect(active.map((p) => p.type)).toEqual(['URGENT', 'TOP']);
  });

  it('комбо URGENT+TOP → promotionRank = 5 (максимум, а не сумма)', () => {
    expect(
      promotionRank(
        [
          { type: 'TOP', until: top.until },
          { type: 'URGENT', until: urgent.until },
        ],
        baseTime,
      ),
    ).toBe(5);
  });

  it('promotionRank без активных промо = 0', () => {
    expect(promotionRank([], baseTime)).toBe(0);
    expect(promotionRank([expiredBoost], baseTime)).toBe(0);
  });

  it('PromotionLike принимает ISO-строки (снимок из очереди/кэша)', () => {
    expect(promotionRank([{ type: 'TOP', until: top.until.toISOString() }], baseTime)).toBe(3);
  });

  it('PROMOTION_RANK соответствует продуктовому контракту', () => {
    expect(PROMOTION_RANK).toEqual({
      BOOST: 1,
      HIGHLIGHT: 2,
      TOP: 3,
      PREMIUM: 4,
      URGENT: 5,
    });
  });
});
