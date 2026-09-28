'use client';

// [track-W13] Табы Авто / Запчасти на странице продавца — показываются
// только если у продавца есть листинги обоих типов. Иначе — single feed.
import type { ListingListItem } from '@avto05/types';
import { cn } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { HomeListingCard } from '@/app/_components/HomeListingCard';

export interface SellerListingsTabsProps {
  sellerId: string;
  vehicles: ListingListItem[];
  parts: ListingListItem[];
  hasMoreVehicles: boolean;
  hasMoreParts: boolean;
}

export function SellerListingsTabs({
  sellerId,
  vehicles,
  parts,
  hasMoreVehicles,
  hasMoreParts,
}: SellerListingsTabsProps) {
  const t = useTranslations('parts.seller.tabs');
  const showTabs = vehicles.length > 0 && parts.length > 0;
  const [active, setActive] = useState<'vehicles' | 'parts'>(
    showTabs || vehicles.length > 0 ? 'vehicles' : 'parts',
  );

  const items = active === 'vehicles' ? vehicles : parts;
  const hasMore = active === 'vehicles' ? hasMoreVehicles : hasMoreParts;

  if (vehicles.length === 0 && parts.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-500">
        У продавца пока нет активных объявлений.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {showTabs ? (
        <div
          role="tablist"
          className="flex gap-1 rounded-md border border-neutral-200 bg-white p-0.5 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={active === 'vehicles'}
            onClick={() => setActive('vehicles')}
            className={cn(
              'rounded-sm px-3 py-1.5 text-sm transition-colors',
              active === 'vehicles'
                ? 'bg-brand-red-500 text-white'
                : 'text-neutral-700 hover:bg-neutral-100',
            )}
            data-testid="seller-tab-vehicles"
          >
            {t('vehicles', { count: vehicles.length })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={active === 'parts'}
            onClick={() => setActive('parts')}
            className={cn(
              'rounded-sm px-3 py-1.5 text-sm transition-colors',
              active === 'parts'
                ? 'bg-brand-red-500 text-white'
                : 'text-neutral-700 hover:bg-neutral-100',
            )}
            data-testid="seller-tab-parts"
          >
            {t('parts', { count: parts.length })}
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item, idx) => (
          <HomeListingCard key={item.id} item={item} priority={idx < 2} />
        ))}
      </div>

      {hasMore ? (
        <Link
          href={`/search?authorId=${encodeURIComponent(sellerId)}${active === 'parts' ? '&kind=PART' : ''}`}
          className="self-end text-sm font-medium text-brand-red-600 hover:text-brand-red-700"
        >
          Все объявления продавца →
        </Link>
      ) : null}
    </div>
  );
}
