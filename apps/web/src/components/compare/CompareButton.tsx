'use client';

import { Scale } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useCompare } from '@/lib/compare/useCompare';

interface CompareButtonProps {
  listingId: string;
  className?: string;
}

export function CompareButton({ listingId, className }: CompareButtonProps) {
  const t = useTranslations('compare');
  const { has, toggle, isFull, hydrated } = useCompare();

  const active = has(listingId);
  const disabled = !active && isFull;

  const base =
    'inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition';
  const style = active
    ? 'border-brand-red-500 bg-brand-red-50 text-brand-red-700 hover:bg-brand-red-100'
    : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400';

  return (
    <button
      type="button"
      onClick={() => toggle(listingId)}
      disabled={disabled || !hydrated}
      aria-pressed={active}
      title={disabled ? t('limit') : undefined}
      className={[base, style, disabled ? 'opacity-60 cursor-not-allowed' : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
    >
      <Scale className="h-4 w-4" aria-hidden="true" />
      {active ? t('added') : t('add')}
    </button>
  );
}
