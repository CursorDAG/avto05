import type { BrandPopularDto } from '@avto05/types';
import Link from 'next/link';

import { BrandLogo } from '@/components/brand/BrandLogo';

interface ThemedHomeBrandTileProps {
  brand: BrandPopularDto;
}

/**
 * Плитка марки в «Популярных марках».
 *
 * Логотипы — настоящие эмблемы, нормализованные к одному квадрату; в покое они
 * обесцвечены и приглушены, при наведении появляется оригинальный цвет
 * (см. BrandLogo). Раньше картинка растягивалась на всю ширину плитки
 * (h-8 w-full object-contain), поэтому wordmark и эмблема занимали разную
 * площадь, а часть марок показывала заглушку вместо логотипа.
 */
export function ThemedHomeBrandTile({ brand }: ThemedHomeBrandTileProps) {
  // В справочнике марка может быть с уточнением («LADA (BA3)»), в плитке
  // показываем короткое имя — иначе ряд выглядит разнородным.
  const label = brand.name.replace(/\s*\([^)]*\)\s*$/, '').trim() || brand.name;

  return (
    <Link
      href={
        brand.id.startsWith('home-')
          ? `/search?q=${encodeURIComponent(brand.name)}`
          : `/search?brandId=${encodeURIComponent(brand.id)}`
      }
      aria-label={label}
      title={label}
      className="group flex w-[76px] shrink-0 snap-start flex-col items-center gap-2 rounded-md py-1 transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red-500 focus-visible:ring-offset-2 sm:w-24"
    >
      <span className="flex h-16 w-16 items-center justify-center">
        <BrandLogo slug={brand.slug} name={label} />
      </span>
      <span className="w-full truncate text-center text-xs font-medium leading-none text-neutral-600 transition-colors group-hover:text-brand-red-700">
        {label}
      </span>
    </Link>
  );
}
