'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import { listingsApi, type ListingListResult } from '@/lib/api/listings';
import { useTelegramBackButton } from '@/lib/telegram';

export function TelegramSearchView() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [yearFrom, setYearFrom] = useState('');
  const [priceTo, setPriceTo] = useState('');
  const [data, setData] = useState<ListingListResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useTelegramBackButton(() => router.back());

  const onSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      const params = {
        q: q.trim() || undefined,
        yearFrom: yearFrom ? Number(yearFrom) : undefined,
        priceTo: priceTo ? Number(priceTo) : undefined,
        limit: 20,
      };
      setLoading(true);
      setError(null);
      listingsApi
        .list(params)
        .then((res) => setData(res))
        .catch((err: unknown) => {
          if (err instanceof ApiError) setError(err.problem.title);
          else setError('load_failed');
        })
        .finally(() => setLoading(false));
    },
    [q, yearFrom, priceTo],
  );

  return (
    <div className="flex flex-col gap-4 p-4 pb-8">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs" style={{ color: 'var(--tg-hint)' }}>
            Поиск
          </span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Марка, модель"
            inputMode="search"
            className="rounded-lg px-3 py-2 text-sm outline-none focus:ring-2"
            style={{
              background: 'var(--tg-secondary-bg, #f1f5f9)',
              color: 'var(--tg-text)',
            }}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs" style={{ color: 'var(--tg-hint)' }}>
              Год от
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
              placeholder="2015"
              min={1900}
              max={2100}
              className="rounded-lg px-3 py-2 text-sm outline-none focus:ring-2"
              style={{
                background: 'var(--tg-secondary-bg, #f1f5f9)',
                color: 'var(--tg-text)',
              }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs" style={{ color: 'var(--tg-hint)' }}>
              Цена до, ₽
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={priceTo}
              onChange={(e) => setPriceTo(e.target.value)}
              placeholder="1 000 000"
              min={0}
              className="rounded-lg px-3 py-2 text-sm outline-none focus:ring-2"
              style={{
                background: 'var(--tg-secondary-bg, #f1f5f9)',
                color: 'var(--tg-text)',
              }}
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-1 rounded-lg py-2 text-sm font-semibold disabled:opacity-60"
          style={{
            background: 'var(--tg-button)',
            color: 'var(--tg-button-text)',
          }}
        >
          {loading ? 'Ищем…' : 'Найти'}
        </button>
      </form>

      <div role="status" aria-live="polite">
        {error ? (
          <p className="text-sm" style={{ color: 'var(--tg-hint)' }}>
            Не удалось выполнить поиск.
          </p>
        ) : null}
        {data ? (
          <p className="text-xs" style={{ color: 'var(--tg-hint)' }}>
            Найдено: {data.items.length}
          </p>
        ) : null}
      </div>

      {data ? (
        <ul className="flex flex-col gap-2">
          {data.items.map((item) => (
            <li key={item.id}>
              <a
                href={`/tg/listing/${item.shortId}`}
                className="flex items-center justify-between rounded-lg p-3 text-sm"
                style={{
                  background: 'var(--tg-secondary-bg, #f1f5f9)',
                  color: 'var(--tg-text)',
                }}
              >
                <span className="line-clamp-1 flex-1">{item.title}</span>
                <span className="ml-2 whitespace-nowrap text-xs font-semibold">
                  {new Intl.NumberFormat('ru-RU', {
                    style: 'currency',
                    currency: item.currency,
                    maximumFractionDigits: 0,
                  }).format(Number(item.price))}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
