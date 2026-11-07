import type { ListingListItem } from '@avto05/types';
import { ArrowRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { ClearHistoryButton } from './ClearHistoryButton';
import { HomeListingCard } from './HomeListingCard';

interface PersonalizedFeedProps {
  items: ListingListItem[];
  matchedCount: number;
  freshCount: number;
}

export async function PersonalizedFeed({ items, matchedCount, freshCount }: PersonalizedFeedProps) {
  const t = await getTranslations('home.personalized');

  if (items.length === 0) return null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 className="section-title text-lg font-semibold text-neutral-900 sm:text-xl">{t('title')}</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-red-50 px-2 py-0.5 text-xs font-medium text-brand-red-700">
              <Sparkles className="h-3 w-3" aria-hidden />
              {t('badge')}
            </span>
          </div>
          <p className="text-xs text-neutral-500">
            {t('subtitle', { matched: matchedCount, fresh: freshCount })}
          </p>
        </div>
        <Link
          href="/search"
          className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-red-600 hover:text-brand-red-700"
        >
          {t('viewAll')}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item, idx) => (
          <HomeListingCard key={item.id} item={item} priority={idx < 2} />
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <ClearHistoryButton />
      </div>
    </div>
  );
}
