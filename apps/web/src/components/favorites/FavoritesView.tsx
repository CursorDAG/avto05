'use client';

import type { ListingDto } from '@avto05/types';
import { Heart, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { FavoriteButton } from './FavoriteButton';

import { SmartPhoto } from '@/components/listing/SmartPhoto';
import { listingsApi } from '@/lib/api/listings';
import { getFavorites, subscribeFavorites } from '@/lib/favorites';

function formatPrice(raw: string, currency: string): string {
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num)) return raw;
  const formatted = new Intl.NumberFormat('ru-RU').format(Math.round(num));
  return `${formatted} ${currency === 'RUB' ? '₽' : currency}`;
}

function subtitle(listing: ListingDto, t: (key: string) => string): string {
  if (listing.kind === 'PART' || listing.kind === 'WHEEL') {
    const parts = [listing.partBrand, listing.partNumber].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : t(listing.kind === 'WHEEL' ? 'wheel' : 'part');
  }
  const mileage =
    listing.mileage && listing.mileage > 0
      ? `${new Intl.NumberFormat('ru-RU').format(listing.mileage)} км`
      : null;
  return [listing.year, mileage].filter(Boolean).join(' · ');
}

export function FavoritesView() {
  const t = useTranslations('favorites');
  const [ids, setIds] = useState<string[]>([]);
  const [items, setItems] = useState<ListingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sync = (): void => setIds(getFavorites());
    sync();
    return subscribeFavorites(sync);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);

    Promise.allSettled(ids.map((id) => listingsApi.get(id, { signal: controller.signal })))
      .then((results) => {
        if (cancelled) return;
        setItems(
          results
            .filter(
              (result): result is PromiseFulfilledResult<ListingDto> =>
                result.status === 'fulfilled',
            )
            .map((result) => result.value),
        );
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [ids]);

  return (
    <div className="container-content py-6 sm:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">{t('subtitle')}</p>
      </header>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white p-12 text-sm text-neutral-500">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          {t('loading')}
        </div>
      ) : failed ? (
        <p className="rounded-xl border border-danger-200 bg-danger-50 p-6 text-sm text-danger-700">
          {t('error')}
        </p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-neutral-200 bg-white p-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-neutral-100">
            <Heart className="h-7 w-7 text-neutral-400" aria-hidden />
          </span>
          <p className="text-base font-semibold text-neutral-900">{t('empty')}</p>
          <p className="max-w-md text-sm text-neutral-500">{t('emptyHint')}</p>
          <Link
            href="/search"
            className="mt-1 inline-flex h-10 items-center rounded-lg bg-theme-blue-700 px-4 text-sm font-semibold text-white hover:bg-theme-blue-800"
          >
            {t('toSearch')}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          {items.map((listing) => {
            const cover = listing.photos[0]?.thumbUrl ?? listing.photos[0]?.url ?? null;
            const meta = subtitle(listing, t);
            return (
              <div
                key={listing.id}
                className="relative flex flex-col overflow-hidden rounded-xl bg-white shadow-xs ring-1 ring-neutral-200/70"
              >
                <Link
                  href={`/listing/${listing.shortId}`}
                  className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                    {cover ? (
                      <SmartPhoto
                        src={cover}
                        alt={listing.title}
                        sizes="(max-width: 640px) 50vw, 25vw"
                        className="absolute inset-0"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center text-xs text-neutral-400">
                        {t('noPhoto')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-2.5 lg:p-3">
                    <p className="text-base font-bold leading-none text-neutral-900">
                      {formatPrice(listing.price, listing.currency)}
                    </p>
                    <h2 className="line-clamp-2 text-sm font-medium leading-snug text-neutral-700">
                      {listing.title}
                    </h2>
                    {meta ? <p className="truncate text-xs text-neutral-500">{meta}</p> : null}
                    <p className="mt-auto truncate text-xs text-neutral-500">{listing.cityName}</p>
                  </div>
                </Link>
                <span className="absolute right-2 top-2 z-10">
                  <FavoriteButton shortId={listing.shortId} />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
