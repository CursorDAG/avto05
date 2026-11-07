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
        'group flex items-center gap-3 rounded-xl border transition-all duration-medium ease-out-quart',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red-500 focus-visible:ring-offset-2',
        featured
          ? 'border-brand-red-300 bg-gradient-to-br from-brand-red-50 to-brand-red-100 p-4 shadow-lg hover:shadow-lg hover:-translate-y-1 sm:p-5'
          : 'border-neutral-200 bg-white p-3 shadow-md hover:border-brand-red-200 hover:bg-brand-red-50/50 hover:shadow-lg hover:-translate-y-1',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-full transition-colors',
          featured
            ? 'h-10 w-10 bg-white text-brand-red-600 ring-2 ring-brand-red-200'
            : 'h-8 w-8 bg-neutral-100 text-neutral-500 group-hover:bg-brand-red-100 group-hover:text-brand-red-600',
        )}
      >
        <MapPin className={featured ? 'h-5 w-5' : 'h-4 w-4'} aria-hidden />
      </div>
      <div className={cn('flex flex-col', featured ? 'gap-1' : 'min-w-0 flex-1')}>
        <span
          className={cn(
            'font-semibold text-neutral-900 transition-colors group-hover:text-brand-red-700',
            featured ? 'text-xl sm:text-2xl' : 'truncate text-sm',
          )}
        >
          {city.name}
        </span>
        <span className={cn('font-medium text-neutral-600 tnum', featured ? 'text-sm' : 'text-xs')}>
          {t('countShort', { count: city.listingCount })}
        </span>
      </div>
    </Link>
  );
}
