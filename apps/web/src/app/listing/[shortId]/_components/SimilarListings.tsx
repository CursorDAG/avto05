import type { ListingListItem } from '@avto05/types';
import { useTranslations } from 'next-intl';

import { HomeListingCard } from '@/app/_components/HomeListingCard';
import { fetchSimilarListingsServer } from '@/lib/api/listings';

interface SimilarListingsProps {
  listingId: string;
  limit?: number;
}

export async function SimilarListings({ listingId, limit = 12 }: SimilarListingsProps) {
  const result = await fetchSimilarListingsServer(listingId, limit);
  const items = result.items as unknown as ListingListItem[];
  return <SimilarListingsView items={items} />;
}

function SimilarListingsView({ items }: { items: ListingListItem[] }) {
  const t = useTranslations('listing.detail.similar');
  if (items.length === 0) {
    return (
      <section aria-labelledby="similar-title" className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 id="similar-title" className="text-lg font-semibold text-neutral-900">
          {t('title')}
        </h2>
        <p className="mt-2 text-sm text-neutral-500">{t('empty')}</p>
      </section>
    );
  }

  // < 4 items → grid; иначе горизонтальный скролл с scroll-snap.
  if (items.length < 4) {
    return (
      <section aria-labelledby="similar-title">
        <h2 id="similar-title" className="mb-4 text-xl font-semibold text-neutral-900">
          {t('title')}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {items.map((item) => (
            <HomeListingCard key={item.id} item={item} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="similar-title">
      <h2 id="similar-title" className="mb-4 text-xl font-semibold text-neutral-900">
        {t('title')}
      </h2>
      <div
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin] sm:mx-0 sm:px-0"
        role="list"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="listitem"
            className="w-64 shrink-0 snap-start sm:w-72"
          >
            <HomeListingCard item={item} />
          </div>
        ))}
      </div>
    </section>
  );
}
