'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import { listingsApi, type ListingListResult } from '@/lib/api/listings';

function formatPrice(price: number | string, currency: string): string {
  const value = typeof price === 'string' ? Number(price) : price;
  if (!Number.isFinite(value)) return `${price} ${currency}`;
  try {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

function formatMileage(mileage: number | undefined | null): string {
  if (mileage == null) return '';
  return `${new Intl.NumberFormat('ru-RU').format(mileage)} км`;
}

interface FeedProps {
  initial?: ListingListResult | null;
}

export function TelegramFeed({ initial = null }: FeedProps) {
  const [data, setData] = useState<ListingListResult | null>(initial);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data) return;
    const controller = new AbortController();
    setLoading(true);
    listingsApi
      .list({ limit: 20, sort: 'freshness' }, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError) setError(err.problem.title);
        else setError('load_failed');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [data]);

  if (loading) {
    return (
      <div className="p-4 text-sm" style={{ color: 'var(--tg-hint)' }}>
        Загрузка объявлений…
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-sm" style={{ color: 'var(--tg-hint)' }}>
        Не удалось загрузить объявления. Попробуйте ещё раз позже.
      </div>
    );
  }

  const items = data?.items ?? [];
  if (!items.length) {
    return (
      <div className="p-6 text-center text-sm" style={{ color: 'var(--tg-hint)' }}>
        Пока нет объявлений.
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2 p-2">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/tg/listing/${item.shortId}`}
            className="flex gap-3 overflow-hidden rounded-xl p-2 transition active:opacity-70"
            style={{ background: 'var(--tg-secondary-bg, #f1f5f9)' }}
          >
            <div
              className="relative h-24 w-32 flex-shrink-0 overflow-hidden rounded-lg"
              style={{ background: 'var(--tg-bg, #ffffff)' }}
            >
              {item.cover ? (
                <Image
                  src={item.cover.thumbUrl}
                  alt={item.title}
                  fill
                  sizes="128px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center text-xs"
                  style={{ color: 'var(--tg-hint)' }}
                >
                  нет фото
                </div>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-between py-1">
              <div>
                <p
                  className="line-clamp-2 text-sm font-medium leading-tight"
                  style={{ color: 'var(--tg-text)' }}
                >
                  {item.title}
                </p>
                <p
                  className="mt-1 text-xs"
                  style={{ color: 'var(--tg-hint)' }}
                >
                  {[item.year, formatMileage(item.mileage)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="text-base font-semibold" style={{ color: 'var(--tg-text)' }}>
                  {formatPrice(item.price, item.currency)}
                </span>
                <span className="text-xs" style={{ color: 'var(--tg-hint)' }}>
                  {item.cityName}
                </span>
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
