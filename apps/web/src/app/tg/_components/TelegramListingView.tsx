'use client';

import type { ListingDto } from '@avto05/types';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ApiError } from '@/lib/api/client';
import { listingsApi } from '@/lib/api/listings';
import {
  getTelegramWebApp,
  useTelegramBackButton,
  useTelegramMainButton,
} from '@/lib/telegram';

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

function formatInt(n: number): string {
  return new Intl.NumberFormat('ru-RU').format(n);
}

interface Props {
  shortId: string;
}

export function TelegramListingView({ shortId }: Props) {
  const router = useRouter();
  const [data, setData] = useState<ListingDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listingsApi
      .get(shortId, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError) setError(err.problem.title);
        else setError('load_failed');
      });
    return () => controller.abort();
  }, [shortId]);

  useTelegramBackButton(() => {
    router.back();
  });

  useTelegramMainButton({
    text: 'Написать продавцу',
    onClick: () => {
      const app = getTelegramWebApp();
      const chatUrl = data
        ? `https://avto05.ru/listing/${data.shortId}?action=contact`
        : `https://avto05.ru/listing/${shortId}`;
      if (app) {
        app.openLink(chatUrl);
      } else if (typeof window !== 'undefined') {
        window.open(chatUrl, '_blank');
      }
    },
    show: !!data,
  });

  if (error) {
    return (
      <div className="p-6 text-sm" style={{ color: 'var(--tg-hint)' }}>
        Не удалось загрузить объявление.
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-sm" style={{ color: 'var(--tg-hint)' }}>
        Загрузка…
      </div>
    );
  }

  const photos = data.photos ?? [];
  const current = photos[photoIndex];

  return (
    <article className="flex flex-col gap-4 pb-20">
      <div
        className="relative aspect-[4/3] w-full overflow-hidden"
        style={{ background: 'var(--tg-secondary-bg, #f1f5f9)' }}
      >
        {current ? (
          <Image
            src={current.url}
            alt={data.title}
            fill
            sizes="100vw"
            className="object-cover"
            priority
            unoptimized
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-sm"
            style={{ color: 'var(--tg-hint)' }}
          >
            нет фото
          </div>
        )}
        {photos.length > 1 ? (
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1">
            {photos.map((photo, i) => (
              <button
                key={photo.id}
                type="button"
                aria-label={`Фото ${i + 1}`}
                onClick={() => setPhotoIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === photoIndex ? 'w-4' : 'w-1.5'
                }`}
                style={{
                  background:
                    i === photoIndex
                      ? 'var(--tg-button, #E11D2B)'
                      : 'rgba(255,255,255,0.7)',
                }}
              />
            ))}
          </div>
        ) : null}
      </div>

      <div className="px-4">
        <h1 className="text-xl font-semibold leading-tight" style={{ color: 'var(--tg-text)' }}>
          {data.title}
        </h1>
        <p className="mt-2 text-2xl font-bold" style={{ color: 'var(--tg-text)' }}>
          {formatPrice(data.price, data.currency)}
        </p>
        <p className="mt-1 text-sm" style={{ color: 'var(--tg-hint)' }}>
          {[data.cityName, data.regionName].filter(Boolean).join(', ')}
        </p>
      </div>

      <dl
        className="mx-4 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl p-3 text-sm"
        style={{ background: 'var(--tg-secondary-bg, #f1f5f9)' }}
      >
        <Spec label="Год" value={data.year != null ? String(data.year) : '—'} />
        <Spec label="Пробег" value={data.mileage != null ? `${formatInt(data.mileage)} км` : '—'} />
        <Spec label="Коробка" value={data.transmission ?? '—'} />
        <Spec label="Топливо" value={data.fuelType ?? '—'} />
        <Spec label="Привод" value={data.drive ?? '—'} />
        <Spec label="Кузов" value={data.bodyType ?? '—'} />
        {data.enginePower ? (
          <Spec label="Мощность" value={`${data.enginePower} л.с.`} />
        ) : null}
        {data.engineVolume ? (
          <Spec label="Объём" value={`${data.engineVolume} л`} />
        ) : null}
        <Spec label="Цвет" value={data.color ?? '—'} />
      </dl>

      {data.description ? (
        <section className="px-4">
          <h2 className="mb-2 text-sm font-semibold" style={{ color: 'var(--tg-text)' }}>
            Описание
          </h2>
          <p
            className="whitespace-pre-wrap text-sm leading-relaxed"
            style={{ color: 'var(--tg-text)' }}
          >
            {data.description}
          </p>
        </section>
      ) : null}
    </article>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-xs" style={{ color: 'var(--tg-hint)' }}>
        {label}
      </dt>
      <dd className="text-right text-xs font-medium" style={{ color: 'var(--tg-text)' }}>
        {value}
      </dd>
    </>
  );
}
