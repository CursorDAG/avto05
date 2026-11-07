'use client';

import { cn } from '@avto05/ui';
import { ArrowUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { SortValue } from '../_lib/filters';
import { SORTS } from '../_lib/filters';

interface SearchSortDropdownProps {
  value: SortValue;
  onChange: (value: SortValue) => void;
}

export function SearchSortDropdown({ value, onChange }: SearchSortDropdownProps) {
  const t = useTranslations('search.sort');

  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-neutral-600">
      <ArrowUpDown className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden />
      <span className="sr-only sm:not-sr-only">{t('label')}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SortValue)}
        className={cn(
          'h-10 w-auto min-w-0 max-w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
        )}
      >
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {t(`option.${s}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
