import type { BrandPopularDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { BrandLogo } from '@/components/brand/BrandLogo';

interface HomeBrandTileProps {
  brand: BrandPopularDto;
}

/**
 * Крупная плитка марки (сетка на главной). Логотип обесцвечен в покое и
 * раскрашивается при наведении — см. BrandLogo.
 */
export function HomeBrandTile({ brand }: HomeBrandTileProps) {
  const t = useTranslations('home.brands');

  return (
    <Link
      href={
        brand.id.startsWith('home-')
          ? `/search?q=${encodeURIComponent(brand.name)}`
          : `/search?brandId=${encodeURIComponent(brand.id)}`
      }
      className={cn(
        'group flex min-w-[120px] flex-col items-center justify-center gap-3 rounded-xl border border-neutral-200',
        'bg-white p-6 shadow-md transition-all duration-medium ease-out-quart',
        'hover:-translate-y-1.5 hover:border-brand-red-300 hover:shadow-lg hover:bg-brand-red-50/30',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red-500 focus-visible:ring-offset-2',
      )}
    >
      <div
        className={cn(
          'flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-neutral-50 to-neutral-100',
          'ring-1 ring-inset ring-neutral-200 transition-all duration-small ease-out-quart',
          'group-hover:ring-brand-red-300 group-hover:from-brand-red-50 group-hover:to-brand-red-100',
        )}
      >
        <BrandLogo slug={brand.slug} name={brand.name} className="h-16 w-16" />
      </div>
      <span className="text-center text-sm font-semibold text-neutral-900 transition-colors group-hover:text-brand-red-700">
        {brand.name}
      </span>
      <span className="text-xs font-medium text-neutral-500 tnum">
        {t('countShort', { count: brand.listingCount })}
      </span>
    </Link>
  );
}
