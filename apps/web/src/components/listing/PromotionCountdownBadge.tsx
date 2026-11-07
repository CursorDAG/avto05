'use client';

import { Flame, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { usePromotionCountdown } from './PromotionEffects';

interface PromotionCountdownBadgeProps {
  type: 'TOP' | 'URGENT';
  endsAt: string | null;
  /** Для карточек главной таймер выносится отдельным элементом. */
  withTimer?: boolean;
}

/**
 * Бейдж платного размещения для карточек вне главной: золотой «ТОП»
 * и «Срочно» с живым обратным отсчётом.
 */
export function PromotionCountdownBadge({
  type,
  endsAt,
  withTimer = true,
}: PromotionCountdownBadgeProps) {
  const t = useTranslations('home.card');
  const left = usePromotionCountdown(type === 'URGENT' ? endsAt : null);

  if (type === 'TOP') {
    return (
      <span className="promo-badge promo-badge--top">
        <Star aria-hidden />
        {t('promo.top')}
      </span>
    );
  }

  return (
    <span className="promo-badge promo-badge--hot">
      <Flame aria-hidden />
      {t('promo.urgent')}
      {withTimer ? <span className="ml-0.5 tabular-nums">{left ?? '—'}</span> : null}
    </span>
  );
}
