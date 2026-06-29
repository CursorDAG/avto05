'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import { apiFetch, ApiError } from '@/lib/api/client';

interface PriceHistoryItem {
  price: string;
  currency: 'RUB' | 'USD' | 'EUR';
  changedAt: string;
}

interface PriceHistoryResponse {
  items: PriceHistoryItem[];
}

interface PriceChartProps {
  listingId: string;
}

interface ChartPoint {
  x: number;
  y: number;
  price: number;
  changedAt: Date;
  currency: PriceHistoryItem['currency'];
}

const CURRENCY_LOCALE: Record<PriceHistoryItem['currency'], string> = {
  RUB: 'ru-RU',
  USD: 'en-US',
  EUR: 'en-GB',
};

const VIEWBOX_W = 600;
const VIEWBOX_H = 220;
const PADDING_X = 48;
const PADDING_TOP = 24;
const PADDING_BOTTOM = 40;

function formatPrice(value: number, currency: PriceHistoryItem['currency']): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function buildPoints(items: PriceHistoryItem[]): ChartPoint[] {
  const sorted = [...items].sort(
    (a, b) => new Date(a.changedAt).getTime() - new Date(b.changedAt).getTime(),
  );
  const prices = sorted.map((i) => Number(i.price));
  const times = sorted.map((i) => new Date(i.changedAt).getTime());
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const minT = times[0]!;
  const maxT = times[times.length - 1]!;
  const spanT = maxT - minT || 1;
  const spanP = maxPrice - minPrice || 1;
  const innerW = VIEWBOX_W - PADDING_X * 2;
  const innerH = VIEWBOX_H - PADDING_TOP - PADDING_BOTTOM;

  return sorted.map((item, idx) => {
    const price = prices[idx]!;
    const t = times[idx]!;
    const x = PADDING_X + ((t - minT) / spanT) * innerW;
    const y = PADDING_TOP + (1 - (price - minPrice) / spanP) * innerH;
    return {
      x,
      y,
      price,
      changedAt: new Date(item.changedAt),
      currency: item.currency,
    };
  });
}

export function PriceChart({ listingId }: PriceChartProps) {
  const t = useTranslations('priceHistory');
  const [items, setItems] = useState<PriceHistoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setError(null);
    apiFetch<PriceHistoryResponse>(
      `/listings/${encodeURIComponent(listingId)}/price-history`,
      { signal: controller.signal },
    )
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch((err: unknown) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        const message =
          err instanceof ApiError ? err.problem.title : t('loadError');
        setError(message);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [listingId, t]);

  const points = useMemo(
    () => (items && items.length >= 2 ? buildPoints(items) : []),
    [items],
  );

  if (error) {
    return (
      <div className="text-sm text-neutral-500" role="status">
        {error}
      </div>
    );
  }

  if (items === null) {
    return (
      <div className="text-sm text-neutral-500" role="status">
        {t('loading')}
      </div>
    );
  }

  if (items.length < 2) {
    return (
      <div className="text-sm text-neutral-500">{t('empty')}</div>
    );
  }

  const currency = points[0]!.currency;
  const locale = CURRENCY_LOCALE[currency];
  const minPrice = Math.min(...points.map((p) => p.price));
  const maxPrice = Math.max(...points.map((p) => p.price));
  const firstDate = points[0]!.changedAt;
  const lastDate = points[points.length - 1]!.changedAt;
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const hovered = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  return (
    <figure
      className="w-full"
      aria-label={t('chartAriaLabel')}
    >
      <svg
        viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
        role="img"
        className="w-full h-auto"
        preserveAspectRatio="none"
      >
        <text
          x={PADDING_X}
          y={PADDING_TOP - 8}
          className="fill-neutral-500"
          fontSize="11"
        >
          {formatPrice(maxPrice, currency)}
        </text>
        <text
          x={PADDING_X}
          y={VIEWBOX_H - PADDING_BOTTOM + 14}
          className="fill-neutral-500"
          fontSize="11"
        >
          {formatPrice(minPrice, currency)}
        </text>

        <line
          x1={PADDING_X}
          y1={VIEWBOX_H - PADDING_BOTTOM}
          x2={VIEWBOX_W - PADDING_X}
          y2={VIEWBOX_H - PADDING_BOTTOM}
          className="stroke-neutral-200"
          strokeWidth="1"
        />

        <path
          d={pathD}
          fill="none"
          className="stroke-brand-red-500"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoveredIdx === i ? 6 : 4}
              className={
                hoveredIdx === i
                  ? 'fill-brand-red-600 stroke-white'
                  : 'fill-brand-red-500 stroke-white'
              }
              strokeWidth="2"
            />
            <rect
              x={p.x - 14}
              y={0}
              width={28}
              height={VIEWBOX_H}
              fill="transparent"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onTouchStart={() => setHoveredIdx(i)}
              onTouchEnd={() => setHoveredIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <title>
                {formatPrice(p.price, currency)} — {formatDate(p.changedAt, locale)}
              </title>
            </rect>
          </g>
        ))}

        <text
          x={PADDING_X}
          y={VIEWBOX_H - 10}
          className="fill-neutral-500"
          fontSize="11"
        >
          {formatDate(firstDate, locale)}
        </text>
        <text
          x={VIEWBOX_W - PADDING_X}
          y={VIEWBOX_H - 10}
          className="fill-neutral-500"
          fontSize="11"
          textAnchor="end"
        >
          {formatDate(lastDate, locale)}
        </text>
      </svg>

      {hovered && (
        <figcaption className="mt-2 text-sm text-neutral-700">
          <span className="font-semibold text-neutral-900">
            {formatPrice(hovered.price, currency)}
          </span>
          <span className="ml-2 text-neutral-500">
            {formatDate(hovered.changedAt, locale)}
          </span>
        </figcaption>
      )}
    </figure>
  );
}
