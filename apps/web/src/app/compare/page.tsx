'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import { apiFetch, ApiError } from '@/lib/api/client';
import { useCompare } from '@/lib/compare/useCompare';

interface CompareListing {
  id: string;
  shortId: string;
  title: string;
  price: string;
  currency: 'RUB' | 'USD' | 'EUR';
  year: number;
  mileage: number;
  brandName: string;
  modelName: string;
  cityName: string;
  regionName: string;
  status: string;
  authorId: string;
  photos: Array<{ url: string }>;
}

const CURRENCY_LOCALE: Record<CompareListing['currency'], string> = {
  RUB: 'ru-RU',
  USD: 'en-US',
  EUR: 'en-GB',
};

function formatPrice(value: string, currency: CompareListing['currency']): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return `${value} ${currency}`;
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(num);
}

function formatMileage(value: number | null | undefined, t: ReturnType<typeof useTranslations<'compare'>>): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const formatted = new Intl.NumberFormat('ru-RU').format(value);
  return t('mileageUnit', { value: formatted });
}

export default function ComparePage() {
  const t = useTranslations('compare');
  const { ids, hydrated, remove, clear } = useCompare();
  const [listings, setListings] = useState<Record<string, CompareListing>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    if (ids.length === 0) {
      setListings({});
      setError(null);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);

    const toFetch = ids.filter((id) => !listings[id]);
    if (toFetch.length === 0) {
      setLoading(false);
      return;
    }

    Promise.allSettled(
      toFetch.map((id) =>
        apiFetch<CompareListing>(`/listings/${encodeURIComponent(id)}`, {
          signal: controller.signal,
        }),
      ),
    )
      .then((results) => {
        if (cancelled) return;
        const next: Record<string, CompareListing> = { ...listings };
        let hadError = false;
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') {
            next[toFetch[idx]!] = r.value;
          } else if (!(r.reason instanceof DOMException && r.reason.name === 'AbortError')) {
            hadError = true;
          }
        });
        setListings(next);
        if (hadError) {
          setError(
            results.find(
              (r) => r.status === 'rejected' && r.reason instanceof ApiError,
            )
              ? t('loadError')
              : t('loadError'),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, hydrated]);

  const items = useMemo(
    () => ids.map((id) => listings[id]).filter((x): x is CompareListing => Boolean(x)),
    [ids, listings],
  );

  if (!hydrated) {
    return <div className="container-content py-12" aria-busy="true" />;
  }

  return (
    <div className="container-content py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-neutral-900 md:text-3xl">
          {t('title')}
        </h1>
        {ids.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="text-sm font-medium text-neutral-600 hover:text-brand-red-600"
          >
            {t('clear')}
          </button>
        )}
      </div>

      {ids.length === 0 ? (
        <p className="text-neutral-600">{t('empty')}</p>
      ) : (
        <>
          {error && (
            <p className="mb-4 text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          {loading && items.length === 0 ? (
            <p className="text-neutral-500">...</p>
          ) : (
            <CompareTable items={items} onRemove={remove} t={t} />
          )}
        </>
      )}
    </div>
  );
}

interface CompareTableProps {
  items: CompareListing[];
  onRemove: (id: string) => void;
  t: ReturnType<typeof useTranslations<'compare'>>;
}

function CompareTable({ items, onRemove, t }: CompareTableProps) {
  const rows: Array<{
    key: string;
    label: string;
    render: (i: CompareListing) => React.ReactNode;
  }> = [
    {
      key: 'photo',
      label: t('columns.photo'),
      render: (i) =>
        i.photos[0]?.url ? (
          <div className="aspect-[4/3] w-full overflow-hidden rounded-md bg-neutral-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={i.photos[0].url}
              alt={i.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        ) : (
          <div className="aspect-[4/3] w-full rounded-md bg-neutral-100" />
        ),
    },
    {
      key: 'title',
      label: t('columns.title'),
      render: (i) => (
        <Link
          href={`/listing/${i.shortId}`}
          className="font-semibold text-neutral-900 hover:text-brand-red-600"
        >
          {i.title}
        </Link>
      ),
    },
    {
      key: 'price',
      label: t('columns.price'),
      render: (i) => (
        <span className="font-semibold text-brand-red-600">
          {formatPrice(i.price, i.currency)}
        </span>
      ),
    },
    { key: 'year', label: t('columns.year'), render: (i) => i.year },
    {
      key: 'mileage',
      label: t('columns.mileage'),
      render: (i) => formatMileage(i.mileage, t),
    },
    {
      key: 'region',
      label: t('columns.region'),
      render: (i) => `${i.cityName}, ${i.regionName}`,
    },
    {
      key: 'brandModel',
      label: t('columns.brandModel'),
      render: (i) => `${i.brandName} ${i.modelName}`,
    },
    { key: 'status', label: t('columns.status'), render: (i) => i.status },
  ];

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-neutral-50 p-3 text-left text-sm font-medium text-neutral-500" />
            {items.map((i) => (
              <th
                key={i.id}
                scope="col"
                className="min-w-[220px] border-b border-neutral-200 bg-white p-3 text-left align-top"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-neutral-900">
                    {i.brandName} {i.modelName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(i.id)}
                    aria-label={t('remove')}
                    className="text-neutral-400 hover:text-brand-red-600"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-neutral-100">
              <th
                scope="row"
                className="sticky left-0 bg-neutral-50 p-3 text-left align-top text-sm font-medium text-neutral-500"
              >
                {row.label}
              </th>
              {items.map((i) => (
                <td key={i.id} className="p-3 align-top text-sm text-neutral-800">
                  {row.render(i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
