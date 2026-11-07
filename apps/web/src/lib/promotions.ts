// [promotion 2026-10-31] Активные продвижения объявления для карточек и списков.
// API отдаёт только актуальные на момент ответа записи, но карточки могут
// рендериться из ISR/клиентского кэша — поэтому срок проверяем ещё раз при рендере.

import { activePromotions, type PromotionLike, type PromotionState } from '@avto05/validators';

export interface ActivePromotionBadges {
  /** ISO-срок активного «ТОП» или null. */
  topUntil: string | null;
  /** ISO-срок активного «Срочно» или null. */
  urgentUntil: string | null;
  /** Все активные продвижения, сильнейшее первым. */
  active: PromotionState[];
}

export function getActivePromotionBadges(
  promotions: readonly PromotionLike[] | null | undefined,
  now: number = Date.now(),
): ActivePromotionBadges {
  const active = activePromotions(promotions ?? [], new Date(now));
  const top = active.find((promotion) => promotion.type === 'TOP');
  const urgent = active.find((promotion) => promotion.type === 'URGENT');
  return {
    topUntil: top ? top.until.toISOString() : null,
    urgentUntil: urgent ? urgent.until.toISOString() : null,
    active,
  };
}
