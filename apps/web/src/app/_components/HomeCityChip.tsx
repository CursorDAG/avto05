import type { CityPopularDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

interface HomeCityChipProps {
  city: CityPopularDto;
  featured?: boolean;
}

export function HomeCityChip({ city, featured = false }: HomeCityChipProps) {
  const t = useTranslations('home.cities');

  return (
    <Link
      href={`/search?cityId=${encodeURIComponent(city.id)}`}
      className={cn(
        'group flex items-center gap-3 rounded-lg border transition-all duration-small ease-out-quart',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
        featured
          ? 'col-span-2 row-span-2 flex-col items-start justify-between border-brand-red-200 bg-brand-red-50 p-5 shadow-xs hover:shadow-sm sm:p-6'
          : 'border-neutral-200 bg-white p-3 shadow-xs hover:-translate-y-px hover:border-brand-red-200 hover:shadow-sm',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-full',
          featured ? 'h-10 w-10 bg-white text-brand-red-500' : 'h-8 w-8 bg-neutral-50 text-neutral-500',
        )}
      >
        <MapPin className={featured ? 'h-5 w-5' : 'h-4 w-4'} aria-hidden />
      </div>
      <div className={cn('flex flex-col', featured ? 'gap-1' : 'min-w-0 flex-1')}>
        <span
          className={cn(
            'font-medium text-neutral-900',
            featured ? 'text-2xl sm:text-3xl' : 'truncate text-sm',
          )}
        >
          {city.name}
        </span>
        <span className={cn('text-neutral-500 tnum', featured ? 'text-sm' : 'text-xs')}>
          {t('countShort', { count: city.listingCount })}
        </span>
      </div>
    </Link>
  );
}
