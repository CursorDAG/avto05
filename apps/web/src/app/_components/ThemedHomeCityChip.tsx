'use client';

import type { CityPopularDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useThemedClasses } from '@/components/theme/ThemedSection';

interface ThemedHomeCityChipProps {
  city: CityPopularDto;
  featured?: boolean;
}

export function ThemedHomeCityChip({ city, featured = false }: ThemedHomeCityChipProps) {
  const t = useTranslations('home.cities');
  const { theme } = useThemedClasses();
  const isMountains = theme === 'mountains';

  if (isMountains) {
    // Новый дизайн для темы Mountains
    if (featured) {
      return (
        <Link
          href={`/search?cityId=${encodeURIComponent(city.id)}`}
          className={cn(
            'group col-span-2 flex items-center gap-4 rounded-xl',
            'border-2 border-theme-blue-400 bg-gradient-to-r from-theme-blue-500 to-theme-blue-600 p-5 shadow-lg',
            'transition-all duration-300',
            'hover:scale-[1.02] hover:shadow-lg hover:shadow-theme-blue-300/50',
            'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-theme-blue-300 focus-visible:ring-offset-2',
          )}
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white shadow-lg">
            <MapPin className="h-7 w-7 text-theme-blue-600" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-bold text-white sm:text-xl">
              {city.name}
            </div>
            <div className="mt-1 text-sm font-semibold text-theme-blue-100 tnum">
              {t('countShort', { count: city.listingCount })}
            </div>
          </div>
        </Link>
      );
    }

    return (
      <Link
        href={`/search?cityId=${encodeURIComponent(city.id)}`}
        className={cn(
          'group flex items-center gap-2 rounded-xl border-2 border-theme-blue-200 bg-white p-2 shadow-md md:gap-3 md:p-4',
          'transition-all duration-300',
          'hover:scale-105 hover:border-theme-blue-400 hover:bg-theme-blue-50 hover:shadow-lg',
          'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-theme-blue-300 focus-visible:ring-offset-2',
        )}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-theme-blue-100 text-theme-blue-600 transition-all group-hover:scale-110 group-hover:bg-theme-blue-500 group-hover:text-white md:h-10 md:w-10">
          <MapPin className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold text-theme-blue-900 transition-colors group-hover:text-theme-blue-700">
            {city.name}
          </div>
          <div className="text-xs font-medium text-theme-blue-600 tnum">
            {t('countShort', { count: city.listingCount })}
          </div>
        </div>
      </Link>
    );
  }

  // Дефолтный дизайн: компактные чипы — четыре крупные карточки с «1 объявление»
  // выглядели пустыми и занимали почти экран.
  const chipClasses = featured
    ? 'border-brand-accent-200 bg-gradient-to-r from-brand-accent-50 to-theme-green-50 text-brand-accent-800'
    : 'border-neutral-200 bg-white text-neutral-800 hover:border-brand-accent-200 hover:bg-brand-accent-50/60';

  return (
    <Link
      href={`/search?cityId=${encodeURIComponent(city.id)}`}
      aria-label={`${city.name}, ${t('countShort', { count: city.listingCount })}`}
      className={cn(
        'group inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition-all duration-200 hover:-translate-y-0.5',
        chipClasses,
      )}
    >
      <MapPin
        className={cn(
          'h-4 w-4 shrink-0 transition-colors',
          featured ? 'text-brand-accent-600' : 'text-neutral-400 group-hover:text-brand-accent-600',
        )}
        aria-hidden
      />
      <span className="font-medium">{city.name}</span>
      <span className="text-xs text-neutral-500 tnum" aria-hidden>
        {city.listingCount}
      </span>
    </Link>
  );
}
