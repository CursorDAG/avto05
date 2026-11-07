'use client';

import { useId } from 'react';

interface HeartIconProps {
  filled?: boolean;
  className?: string;
}

/**
 * Сердечко избранного: алый → розовый градиент. Заливка появляется в
 * избранном, контур всегда цветной.
 */
export function HeartIcon({ filled = false, className }: HeartIconProps) {
  const gradientId = useId().replace(/:/g, '');

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id={gradientId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e11d2b" />
          <stop offset="55%" stopColor="#ff3d6e" />
          <stop offset="100%" stopColor="#ff9ab8" />
        </linearGradient>
      </defs>
      <path
        d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
        fill={filled ? `url(#${gradientId})` : 'none'}
        stroke={`url(#${gradientId})`}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
