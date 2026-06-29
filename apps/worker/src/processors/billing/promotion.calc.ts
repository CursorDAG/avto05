import type { PromotionType } from '@avto05/db';
import type { TariffFeatures } from '@avto05/validators';
import type { z } from 'zod';

type Features = z.infer<typeof TariffFeatures>;

export interface PromotionEffect {
  promotionType: PromotionType;
  promotedUntil: Date;
}

const DEFAULT_BOOST_DAYS = 1;

// Чистая функция расчёта эффекта продвижения. Используется и в API,
// и в воркере; покрыта unit-тестами.
//
// Контракт: BOOST/HIGHLIGHT/TOP/PREMIUM — отображение features.kind на
// PromotionType из schema.prisma. Длительность берётся из
// features.promotionDays, иначе — Tariff.durationDays, иначе — 1 день для BOOST.
//
// Schema-deviation (документировано в HANDOVER-track-J.md):
// schema.prisma имеет одно поле (promotionType, promotedUntil) на Listing —
// поэтому одновременно может быть активна только одна "ступень" продвижения.
// Покупка более высокой ступени поверх более низкой — продлевает/перекрывает.
// Покупка более низкой поверх более высокой — приоритет у действующей высокой.
export function computePromotionEffect(
  features: Features,
  tariffDurationDays: number | null,
  now: Date = new Date(),
): PromotionEffect | null {
  switch (features.kind) {
    case 'BOOST':
      return {
        promotionType: 'BOOST',
        promotedUntil: addDays(now, features.promotionDays ?? tariffDurationDays ?? DEFAULT_BOOST_DAYS),
      };
    case 'TOP':
      return {
        promotionType: 'TOP',
        promotedUntil: addDays(now, requiredDays(features, tariffDurationDays)),
      };
    case 'PREMIUM':
      return {
        promotionType: 'PREMIUM',
        promotedUntil: addDays(now, requiredDays(features, tariffDurationDays)),
      };
    case 'DEALER':
      return null;
    default:
      return null;
  }
}

const PRIORITY: Record<PromotionType, number> = {
  BOOST: 1,
  HIGHLIGHT: 2,
  TOP: 3,
  PREMIUM: 4,
};

// Решаем, нужно ли заменить текущее продвижение на новое (см. контракт выше).
export function shouldOverride(
  current: { promotionType: PromotionType | null; promotedUntil: Date | null },
  next: PromotionEffect,
  now: Date = new Date(),
): boolean {
  if (!current.promotionType || !current.promotedUntil) return true;
  if (current.promotedUntil <= now) return true;
  if (PRIORITY[next.promotionType] > PRIORITY[current.promotionType]) return true;
  if (PRIORITY[next.promotionType] === PRIORITY[current.promotionType]) {
    // Один уровень — продление, дальнейшая логика в mergePromotion.
    return true;
  }
  return false;
}

export function mergePromotion(
  current: { promotionType: PromotionType | null; promotedUntil: Date | null },
  next: PromotionEffect,
  now: Date = new Date(),
): PromotionEffect {
  if (!shouldOverride(current, next, now)) {
    return {
      promotionType: current.promotionType as PromotionType,
      promotedUntil: current.promotedUntil as Date,
    };
  }
  if (
    current.promotionType === next.promotionType &&
    current.promotedUntil &&
    current.promotedUntil > now
  ) {
    return {
      promotionType: next.promotionType,
      // Продление: добавляем разницу до новой даты на хвост текущей.
      promotedUntil: new Date(
        current.promotedUntil.getTime() + (next.promotedUntil.getTime() - now.getTime()),
      ),
    };
  }
  return next;
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 24 * 3600 * 1000);
}

function requiredDays(features: Features, tariffDurationDays: number | null): number {
  const days = features.promotionDays ?? tariffDurationDays;
  if (!days || days <= 0) {
    throw new Error(
      `Tariff features.promotionDays или Tariff.durationDays обязательны для kind=${features.kind}.`,
    );
  }
  return days;
}
