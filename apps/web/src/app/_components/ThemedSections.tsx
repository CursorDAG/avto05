'use client';

import type { BrandPopularDto, CityPopularDto } from '@avto05/types';
import { cn } from '@avto05/ui';

import { ThemedHomeBrandTile } from './ThemedHomeBrandTile';
import { ThemedHomeCityChip } from './ThemedHomeCityChip';

import { ThemedSectionLink } from '@/components/theme/ThemedSectionLink';
import { useTheme } from '@/contexts/ThemeContext';

interface ThemedSectionsProps {
  popularCities: CityPopularDto[];
  featuredCity: CityPopularDto | undefined;
  otherCities: CityPopularDto[];
  brandTiles: BrandPopularDto[];
  translations: {
    citiesTitle: string;
    citiesViewAll: string;
    brandsTitle: string;
    brandsViewAll: string;
  };
}

/**
 * Клиентский wrapper для секций с темизацией.
 * Нужен, чтобы useTheme() работал корректно внутри серверного page.tsx.
 * Категории вынесены в HomeCategoryTabs под поиском — здесь только география.
 */
export function ThemedSections({
  popularCities,
  featuredCity,
  otherCities,
  brandTiles,
  translations,
}: ThemedSectionsProps) {
  const { theme } = useTheme();
  const isMountains = theme === 'mountains';
  const linkedBrandTiles = brandTiles.filter((brand) => !brand.id.startsWith('home-'));

  return (
    <>
      {/* Популярные города */}
      {popularCities.length > 0 ? (
        <section className={cn('container-content py-6 sm:py-8', isMountains && 'py-8 sm:py-12')}>
          <div className={cn('mb-4 flex items-end justify-between gap-4', isMountains && 'mb-6')}>
            <h2 className="text-base font-semibold text-neutral-900 sm:text-lg">
              {translations.citiesTitle}
            </h2>
            <ThemedSectionLink href="/search">{translations.citiesViewAll}</ThemedSectionLink>
          </div>
          <div
            className={cn(
              isMountains
                ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4'
                : 'flex flex-wrap gap-2',
            )}
          >
            {featuredCity ? <ThemedHomeCityChip city={featuredCity} featured /> : null}
            {otherCities.slice(0, 7).map((c) => (
              <ThemedHomeCityChip key={c.id} city={c} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Популярные марки */}
      {linkedBrandTiles.length > 0 ? (
        <section className="container-content py-5 sm:py-6">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-neutral-900 sm:text-lg">
              {translations.brandsTitle}
            </h2>
            <ThemedSectionLink href="/search">{translations.brandsViewAll}</ThemedSectionLink>
          </div>
          <div className="no-scrollbar -mx-4 flex min-w-0 snap-x snap-mandatory items-center justify-between gap-2 overflow-x-auto px-4 sm:mx-0 sm:gap-3 sm:px-0 sm:snap-none">
            {linkedBrandTiles.map((b) => (
              <ThemedHomeBrandTile key={b.id} brand={b} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
