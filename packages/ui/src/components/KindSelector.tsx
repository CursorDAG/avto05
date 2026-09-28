// [track-W13] Презентационный селектор типа листинга. i18n-обёртка живёт в
// apps/web/src/components/parts/KindSelector.tsx.
import { Car, Cog, Disc3, type LucideIcon } from 'lucide-react';

import { cn } from '../lib/cn';

export type ListingKindOption = 'VEHICLE' | 'PART' | 'WHEEL';

export interface KindSelectorOption {
  value: ListingKindOption;
  label: string;
}

export interface KindSelectorProps {
  title: string;
  options: KindSelectorOption[];
  value: ListingKindOption;
  onChange: (value: ListingKindOption) => void;
  className?: string;
}

const ICONS: Record<ListingKindOption, LucideIcon> = {
  VEHICLE: Car,
  PART: Cog,
  WHEEL: Disc3,
};

export function KindSelector({ title, options, value, onChange, className }: KindSelectorProps) {
  return (
    <fieldset className={cn('flex flex-col gap-3', className)}>
      <legend className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
        {title}
      </legend>
      <div role="radiogroup" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {options.map(({ value: optValue, label }) => {
          const Icon = ICONS[optValue];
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
              <span className="text-base font-semibold">{label}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
