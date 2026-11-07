import type { BrandDto, CategoryCountDto, RegionDto } from '@avto05/types';

import { HomeCategoryTabs } from './HomeCategoryTabs';
import { ThemedHomeSearch } from './ThemedHomeSearch';

interface HomeHeroProps {
  regions: RegionDto[];
  brands: BrandDto[];
  categories: CategoryCountDto[];
  defaultRegionIso: string;
}

/**
 * Поисковая полоса главной: градиентное небо и горы — только фон, без
 * маркетингового блока над поиском. На мобильном скрыта: поиск уже в шапке,
 * а пустая градиентная полоса без контента выглядела бы просто декором.
 */
export function HomeHero({ regions, brands, categories, defaultRegionIso }: HomeHeroProps) {
  return (
    <section className="bg-hero-sky relative isolate hidden overflow-hidden lg:block">
      <div aria-hidden className="hero-decor pointer-events-none absolute inset-0 -z-10">
        <svg
          className="absolute inset-x-0 bottom-0 h-32 w-full sm:h-48"
          viewBox="0 0 1440 240"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 200 L150 112 L285 168 L430 78 L600 185 L760 112 L925 190 L1085 100 L1245 172 L1440 118 L1440 240 L0 240 Z"
            className="fill-brand-accent-600/10"
          />
          <path
            d="M0 218 L170 158 L345 198 L520 142 L705 208 L900 156 L1090 218 L1270 166 L1440 206 L1440 240 L0 240 Z"
            className="fill-theme-green-700/10"
          />
        </svg>
      </div>

      <div className="container-content relative z-10 py-8">
        <ThemedHomeSearch regions={regions} brands={brands} defaultRegionIso={defaultRegionIso} />
        <HomeCategoryTabs categories={categories} />
      </div>
    </section>
  );
}
