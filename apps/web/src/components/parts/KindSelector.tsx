'use client';

// [track-W13] Шаг 0 формы подачи: выбор типа объявления (Авто / Запчасть / Шины и диски).
import { cn } from '@avto05/ui';
import { Car, Cog, Disc3 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export type ListingKindOption = 'VEHICLE' | 'PART' | 'WHEEL';

export interface KindSelectorProps {
  value: ListingKindOption;
  onChange: (value: ListingKindOption) => void;
  className?: string;
}

const OPTIONS: ReadonlyArray<{
  value: ListingKindOption;
  Icon: typeof Car;
  i18nKey: 'vehicle' | 'part' | 'wheel';
}> = [
  { value: 'VEHICLE', Icon: Car, i18nKey: 'vehicle' },
  { value: 'PART', Icon: Cog, i18nKey: 'part' },
  { value: 'WHEEL', Icon: Disc3, i18nKey: 'wheel' },
];

export function KindSelector({ value, onChange, className }: KindSelectorProps) {
  const t = useTranslations('parts.form.kindSelector');

  return (
    <fieldset className={cn('flex flex-col gap-3', className)}>
      <legend className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
        {t('title')}
      </legend>
      <div
        role="radiogroup"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        data-testid="kind-selector"
      >
        {OPTIONS.map(({ value: optValue, Icon, i18nKey }) => {
          const checked = value === optValue;
          return (
            <button
              type="button"
              key={optValue}
              role="radio"
              aria-checked={checked}
              data-value={optValue}
              onClick={() => onChange(optValue)}
              className={cn(
                'flex flex-col items-start gap-2 rounded-lg border p-4 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
                checked
                  ? 'border-brand-red-500 bg-brand-red-500/5 text-neutral-900'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-brand-red-500/40',
              )}
            >
              <Icon
                className={cn('h-6 w-6', checked ? 'text-brand-red-600' : 'text-neutral-500')}
                aria-hidden
              />
              <span className="text-base font-semibold">{t(i18nKey)}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
