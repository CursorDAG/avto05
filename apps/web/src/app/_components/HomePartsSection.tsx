// [track-W13] Серверная секция «Запчасти и разборки» на главной.
import type { CategoryNodeDto, ListingListItem } from '@avto05/types';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { HomeListingCard } from './HomeListingCard';

import { PartsCategoryCard } from '@/components/parts/PartsCategoryCard';

export interface HomePartsSectionProps {
  partsRoot: CategoryNodeDto | null;
  recentParts: ListingListItem[];
}

export async function HomePartsSection({ partsRoot, recentParts }: HomePartsSectionProps) {
  if (!partsRoot || partsRoot.children.length === 0) return null;
  const t = await getTranslations('parts.home');
  const tCats = await getTranslations('parts.catalog.categories');
  const topCats = partsRoot.children.slice(0, 5);

  function labelFor(slug: string, fallback: string): string {
    const leaf = slug.split('/').pop() ?? slug;
    try {
      return tCats(leaf);
    } catch {
      return fallback;
    }
  }

  return (
    <section className="container-content py-8 sm:py-12" data-testid="home-parts-section">
      <div className="mb-5 flex items-end justify-between gap-4 sm:mb-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold text-neutral-900 sm:text-2xl">
            {t('sectionTitle')}
          </h2>
          <p className="text-base text-neutral-600">{t('sectionSubtitle')}</p>
        </div>
        <Link
          href="/parts"
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-red-600 transition-colors hover:text-brand-red-700"
        >
          {t('allCategories')}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>

      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {topCats.map((cat) => (
          <div key={cat.slug} className="w-2/5 sm:w-1/4 lg:w-1/6 shrink-0 snap-start">
            <PartsCategoryCard
              slug={cat.slug}
              label={labelFor(cat.slug, cat.name)}
              href={`/search?kind=PART&partCategorySlug=${encodeURIComponent(cat.slug)}`}
              className="h-full"
            />
          </div>
        ))}
      </div>

      {recentParts.length > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
          {recentParts.slice(0, 5).map((item) => (
            <HomeListingCard key={item.id} item={item} priority={false} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
