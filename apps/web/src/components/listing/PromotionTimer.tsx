'use client';

import { Flame } from 'lucide-react';

import { usePromotionCountdown } from './PromotionEffects';

interface PromotionTimerProps {
  endsAt: string | null;
  className?: string;
}

/**
 * Отдельный таймер платного «Срочно»: по макету висит на правом верхнем углу
 * карточки и выходит за её границы наполовину, а не живёт внутри бейджа.
 */
export function PromotionTimer({ endsAt, className }: PromotionTimerProps) {
  const left = usePromotionCountdown(endsAt);
  return (
    <span className={className ? `promo-timer ${className}` : 'promo-timer'} role="timer">
      <Flame aria-hidden />
      <span>
        <span className="promo-timer__label">ОСТАЛОСЬ</span>
        <span className="promo-timer__value">{left ?? '—'}</span>
      </span>
    </span>
  );
}
