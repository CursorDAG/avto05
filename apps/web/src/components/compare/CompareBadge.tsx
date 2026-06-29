'use client';

import { Scale } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useCompare } from '@/lib/compare/useCompare';

export function CompareBadge() {
  const t = useTranslations('compare');
  const { count, hydrated } = useCompare();

  if (!hydrated || count === 0) return null;

  return (
    <Link
      href="/compare"
      aria-label={t('badgeAria')}
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-neutral-300 bg-white text-neutral-700 transition hover:border-brand-red-500 hover:text-brand-red-600"
    >
      <Scale className="h-5 w-5" aria-hidden="true" />
      <span
        className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-red-500 px-1 text-xs font-semibold text-white"
        aria-hidden="true"
      >
        {count}
      </span>
    </Link>
  );
}
