// Доменная логика продвижений объявления: чистые функции без Prisma.
// Используется API (бонусные кредиты), воркером (оплата тарифа) и поисковым
// индексом (promotionRank), чтобы правила были одинаковыми во всех путях.
//
// [contract-change 2026-10-31] Продвижения независимы: «Срочно» и «ТОП»
// могут быть активны одновременно, у каждого свой срок until. Повторное
// применение того же типа продлевает срок (остаток + новая длительность).

import type { z } from 'zod';

import type { TariffFeatures } from './billing.js';
import type { PromotionType } from './enums.js';

export interface PromotionState {
  type: PromotionType;
  until: Date;
}

/** Продвижение в «сыром» виде: из БД приходит Date, из DTO — ISO-строка. */
export type PromotionLike = { type: PromotionType; until: Date | string };

export interface PromotionEffect extends PromotionState {}

const DEFAULT_BOOST_DAYS = 1;

/** Вес типа в поисковой выдаче (больше — выше). */
export const PROMOTION_RANK: Record<PromotionType, number> = {
  BOOST: 1,
  HIGHLIGHT: 2,
  TOP: 3,
  PREMIUM: 4,
  // «Срочно» — платное и с дедлайном, поэтому в поиске стоит выше ТОП.
  URGENT: 5,
};

type TariffKind = z.infer<typeof TariffFeatures>['kind'];

const KIND_TO_PROMOTION: Partial<Record<TariffKind, PromotionType>> = {
  BOOST: 'BOOST',
  TOP: 'TOP',
  PREMIUM: 'PREMIUM',
  URGENT: 'URGENT',
};

/**
 * Эффект оплаченного тарифа: какой тип продвижения и до какого момента.
 * DEALER и неизвестные kind не дают продвижения (null).
 */
export function computePromotionEffect(
  features: z.infer<typeof TariffFeatures>,
  tariffDurationDays: number | null,
  now: Date = new Date(),
): PromotionEffect | null {
  const type = KIND_TO_PROMOTION[features.kind];
  if (!type) return null;

  const days =
    type === 'BOOST'
      ? (features.promotionDays ?? tariffDurationDays ?? DEFAULT_BOOST_DAYS)
      : requiredDays(features, tariffDurationDays);

  return { type, until: addDays(now, days) };
}

/** Активные на момент now продвижения, отсортированные по весу (сильное первым). */
export function activePromotions(
  promotions: readonly PromotionLike[],
  now: Date = new Date(),
): PromotionState[] {
  return promotions
    .map((promotion) => ({ type: promotion.type, until: toDate(promotion.until) }))
    .filter((promotion) => promotion.until.getTime() > now.getTime())
    .sort(comparePromotions);
}

/** Вес самого сильного активного продвижения; 0 — продвижения нет. */
export function promotionRank(
  promotions: readonly PromotionLike[],
  now: Date = new Date(),
): number {
  const strongest = activePromotions(promotions, now)[0];
  return strongest ? PROMOTION_RANK[strongest.type] : 0;
}

/**
 * Применяет эффект к текущему набору продвижений:
 * - тот же тип уже активен → срок продлевается на длительность эффекта
 *   (остаток + новая длительность, как раньше для одной ступени);
 * - другого типа → добавляется независимо, действующие не трогаем;
 * - истёкшие записи из результата выпадают.
 */
export function mergePromotions(
  current: readonly PromotionLike[],
  effect: PromotionEffect,
  now: Date = new Date(),
): PromotionState[] {
  const active = activePromotions(current, now);
  const existingIndex = active.findIndex((promotion) => promotion.type === effect.type);

  if (existingIndex === -1) {
    active.push({ type: effect.type, until: effect.until });
  } else {
    const existing = active[existingIndex]!;
    active[existingIndex] = {
      type: effect.type,
      until: new Date(existing.until.getTime() + (effect.until.getTime() - now.getTime())),
    };
  }

  return active.sort(comparePromotions);
}

export function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function comparePromotions(a: PromotionState, b: PromotionState): number {
  return PROMOTION_RANK[b.type] - PROMOTION_RANK[a.type] || a.type.localeCompare(b.type);
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 24 * 3600 * 1000);
}

function requiredDays(
  features: z.infer<typeof TariffFeatures>,
  tariffDurationDays: number | null,
): number {
  const days = features.promotionDays ?? tariffDurationDays;
  if (!days || days <= 0) {
    throw new Error(
      `Tariff features.promotionDays или Tariff.durationDays обязательны для kind=${features.kind}.`,
    );
  }
  return days;
}
