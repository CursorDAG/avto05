'use client';

import { cn } from '@avto05/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { HeartIcon } from './HeartIcon';

import { getFavorites, subscribeFavorites, toggleFavorite } from '@/lib/favorites';

/** Искры разлетаются вверх от сердечка; смещения — в CSS-переменной. */
const PARTICLES = [
  { x: '-16px', delay: 0, size: 'h-1 w-1', color: 'bg-danger-500' },
  { x: '-11px', delay: 35, size: 'h-1.5 w-1.5', color: 'bg-warning-400' },
  { x: '-6px', delay: 10, size: 'h-1 w-1', color: 'bg-danger-300' },
  { x: '-1px', delay: 55, size: 'h-2 w-2', color: 'bg-warning-300' },
  { x: '4px', delay: 20, size: 'h-1 w-1', color: 'bg-danger-400' },
  { x: '9px', delay: 65, size: 'h-1.5 w-1.5', color: 'bg-danger-200' },
  { x: '14px', delay: 40, size: 'h-1 w-1', color: 'bg-warning-400' },
  { x: '18px', delay: 80, size: 'h-1 w-1', color: 'bg-danger-300' },
];

function FlameIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 20" className={className} aria-hidden>
      <path
        d="M8 1c2.8 3.4 5.2 5.8 5.2 9.1A5.2 5.2 0 0 1 8 15.4 5.2 5.2 0 0 1 2.8 10.1C2.8 6.8 5.2 4.4 8 1Z"
        fill="#ff4d2e"
      />
      <path
        d="M8 8.1c1.2 1.6 2.1 2.6 2.1 4A2.1 2.1 0 0 1 8 14.2a2.1 2.1 0 0 1-2.1-2.1c0-1.4.9-2.4 2.1-4Z"
        fill="#ffd166"
      />
    </svg>
  );
}

interface FavoriteButtonProps {
  shortId: string;
  className?: string;
}

/**
 * Сердечко на карточке объявления. Хранится в localStorage (как и кнопка на
 * странице объявления): у избранного пока нет серверного хранилища.
 * При добавлении в избранное из сердечка вверх летят искры.
 */
export function FavoriteButton({ shortId, className }: FavoriteButtonProps) {
  const t = useTranslations('home.card');
  const [active, setActive] = useState(false);
  const [burst, setBurst] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = () => setActive(getFavorites().includes(shortId));
    sync();
    return subscribeFavorites(sync);
  }, [shortId]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  function onClick(event: React.MouseEvent<HTMLButtonElement>): void {
    event.preventDefault();
    event.stopPropagation();

    const wasActive = active;
    toggleFavorite(shortId);

    if (!wasActive) {
      setBurst((value) => value + 1);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setBurst(0), 900);
    }
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? t('favoriteRemove') : t('favorite')}
      onClick={onClick}
      className={cn(
        'relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/70 bg-white/90 shadow-sm backdrop-blur transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
        className,
      )}
    >
      {burst > 0 ? (
        <>
          <span
            key={`ring-${burst}`}
            aria-hidden
            className="heart-ring pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-danger-400/60"
          />
          <span
            key={`fire-${burst}`}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0"
          >
            <span className="heart-flame absolute left-1/2 top-0 h-4 w-3 -translate-x-1/2">
              <FlameIcon className="h-full w-full" />
            </span>
            {PARTICLES.map((particle, index) => (
              <span
                key={index}
                className={cn('heart-spark absolute left-1/2 top-0 rounded-full', particle.size, particle.color)}
                style={
                  {
                    '--spark-x': particle.x,
                    animationDelay: `${particle.delay}ms`,
                  } as CSSProperties
                }
              />
            ))}
          </span>
        </>
      ) : null}
      <HeartIcon
        key={burst}
        filled={active}
        className={cn('h-4 w-4', burst > 0 && 'heart-pop', active && 'heart-glow')}
      />
    </button>
  );
}
