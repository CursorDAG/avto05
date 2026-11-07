'use client';

import { cn } from '@avto05/ui';

import { PromotionCountdownBadge } from './PromotionCountdownBadge';

interface PromotionBadgesProps {
  /** ISO-срок активного «ТОП» (уже отфильтрован по until > now). */
  topUntil: string | null;
  /** ISO-срок активного «Срочно» (уже отфильтрован по until > now). */
  urgentUntil: string | null;
  /** Для карточек, где таймер «Срочно» вынесен отдельным элементом. */
  withTimer?: boolean;
  className?: string;
}

/**
 * Оба платных бейджа одновременно: «Срочно» (с живым таймером) и «ТОП».
 * Продвижения независимы и могут действовать на одном объявлении сразу.
 */
export function PromotionBadges({
  topUntil,
  urgentUntil,
  withTimer = true,
  className,
}: PromotionBadgesProps) {
  if (!topUntil && !urgentUntil) return null;
  return (
    <span className={cn('inline-flex flex-col items-start gap-1', className)}>
      {urgentUntil ? (
        <PromotionCountdownBadge type="URGENT" endsAt={urgentUntil} withTimer={withTimer} />
      ) : null}
      {topUntil ? <PromotionCountdownBadge type="TOP" endsAt={topUntil} /> : null}
    </span>
  );
}
