'use client';

import type { ListingDto, RecentlyViewedItemDto } from '@avto05/types';
import { Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { SmartPhoto } from '@/components/listing/SmartPhoto';
import { meApi } from '@/lib/api/auth';
import { apiFetch, ApiError } from '@/lib/api/client';
import { getAccessToken } from '@/lib/api/token-store';
import { hasSessionMarker } from '@/lib/auth/session-marker';
import {
  useRecentlyViewedLocal,
  useRecentlyViewedServer,
} from '@/lib/recently-viewed/useRecentlyViewed';

export interface RecentlyViewedProps {
  limit?: number;
  className?: string;
  showClear?: boolean;
}

export function RecentlyViewed({ limit = 12, className, showClear = true }: RecentlyViewedProps) {
  const t = useTranslations('recentlyViewed');
  const [authState, setAuthState] = useState<'unknown' | 'auth' | 'anon'>('unknown');

  useEffect(() => {
    // Гость: ни токена, ни cookie-сессии — сразу локальная история, без 401.
    if (!getAccessToken() && !hasSessionMarker()) {
      setAuthState('anon');
      return;
    }

    let cancelled = false;
    meApi
      .get()
      .then(() => {
        if (!cancelled) setAuthState('auth');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) setAuthState('anon');
        else setAuthState('anon');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (authState === 'unknown') {
    return (
      <Section title={t('title')}>
        <p className="text-sm text-neutral-500">{t('loading')}</p>
      </Section>
    );
  }
  if (authState === 'auth') {
    return <RecentlyViewedServer limit={limit} className={className} showClear={showClear} />;
  }
  return <RecentlyViewedAnon limit={limit} className={className} showClear={showClear} />;
}

function RecentlyViewedServer({
  limit,
  className,
  showClear,
}: Required<Pick<RecentlyViewedProps, 'limit' | 'showClear'>> & {
  className?: string;
}) {
  const t = useTranslations('recentlyViewed');
  const { items, loading, error, remove, clear } = useRecentlyViewedServer(limit);

  return (
    <Section className={className} title={t('title')}>
      {loading && <p className="text-sm text-neutral-500">{t('loading')}</p>}
      {!loading && error && <p className="text-sm text-brand-red-600">{t('loadError')}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-neutral-500">{t('empty')}</p>
      )}
      {!loading && !error && items.length > 0 && (
        <>
          <Grid>
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                onRemove={() => void remove(item.id)}
                removeLabel={t('remove')}
              />
            ))}
          </Grid>
          {showClear && (
            <button
              type="button"
              onClick={() => void clear()}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-neutral-600 hover:text-brand-red-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t('clear')}
            </button>
          )}
        </>
      )}
    </Section>
  );
}

function RecentlyViewedAnon({
  limit,
  className,
  showClear,
}: Required<Pick<RecentlyViewedProps, 'limit' | 'showClear'>> & {
  className?: string;
}) {
  const t = useTranslations('recentlyViewed');
  const { entries, hydrated, remove, clear } = useRecentlyViewedLocal();
  const [items, setItems] = useState<RecentlyViewedItemDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    if (entries.length === 0) {
      setItems([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    // Анонимный путь: используем sync-эндпоинт чтобы получить превью с сервера
    // не требует записи. Однако sync требует auth → используем публичный fallback:
    // последовательно дёргаем /listings/:id (он Public) и собираем превью.
    void Promise.allSettled(
      entries.slice(0, limit).map(async (e) => {
        try {
          const data = await apiFetch<ListingDto>(`/listings/${encodeURIComponent(e.id)}`, {
            method: 'GET',
          });
          const cover = [...data.photos].sort((a, b) => a.sortOrder - b.sortOrder)[0] ?? null;
          return {
            id: data.id,
            shortId: data.shortId,
            title: data.title,
            price: data.price,
            currency: data.currency,
            status: data.status,
            promotions: data.promotions,
            primaryPhoto: cover,
            viewedAt: new Date(e.viewedAt).toISOString(),
          } satisfies RecentlyViewedItemDto;
        } catch (err) {
          if (err instanceof ApiError) return null;
          throw err;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      const ok: RecentlyViewedItemDto[] = [];
      let failed = 0;
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) ok.push(r.value);
        else if (r.status === 'rejected') failed += 1;
      }
      setItems(ok);
      if (ok.length === 0 && failed > 0) setError(t('loadError'));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [entries, hydrated, limit, t]);

  if (!hydrated) return null;

  return (
    <Section className={className} title={t('title')}>
      {loading && <p className="text-sm text-neutral-500">{t('loading')}</p>}
      {!loading && error && <p className="text-sm text-brand-red-600">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-neutral-500">{t('empty')}</p>
      )}
      {!loading && !error && items.length > 0 && (
        <>
          <Grid>
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                onRemove={() => remove(item.id)}
                removeLabel={t('remove')}
              />
            ))}
          </Grid>
          {showClear && (
            <button
              type="button"
              onClick={() => clear()}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-neutral-600 hover:text-brand-red-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t('clear')}
            </button>
          )}
        </>
      )}
    </Section>
  );
}

function Section({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby="recently-viewed-heading" className={className}>
      <h2 id="recently-viewed-heading" className="mb-4 text-xl font-semibold text-neutral-900">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {children}
    </ul>
  );
}

function ItemCard({
  item,
  onRemove,
  removeLabel,
}: {
  item: RecentlyViewedItemDto;
  onRemove: () => void;
  removeLabel: string;
}) {
  return (
    <li className="group relative">
      <Link
        href={`/listing/${item.shortId}`}
        className="block overflow-hidden rounded-lg border border-neutral-200 bg-white transition hover:border-brand-red-500 hover:shadow-sm"
      >
        <div className="relative aspect-[4/3] bg-neutral-100">
          {item.primaryPhoto ? (
            <SmartPhoto
              src={item.primaryPhoto.thumbUrl}
              alt={item.title}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 200px"
              className="absolute inset-0"
            />
          ) : null}
        </div>
        <div className="p-2">
          <p className="line-clamp-2 text-sm font-medium text-neutral-900">{item.title}</p>
          <p className="mt-1 text-sm font-semibold text-brand-red-600">
            {formatPrice(item.price, item.currency)}
          </p>
        </div>
      </Link>
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-neutral-500 opacity-0 shadow-sm transition group-hover:opacity-100 hover:text-brand-red-600 focus:opacity-100"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

function formatPrice(price: string, currency: string): string {
  const num = Number(price);
  if (!Number.isFinite(num)) return `${price} ${currency}`;
  try {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(num);
  } catch {
    return `${num.toLocaleString('ru-RU')} ${currency}`;
  }
}
