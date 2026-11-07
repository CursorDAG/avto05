'use client';

import type { ListingListItem } from '@avto05/types';
import { Badge, cn } from '@avto05/ui';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { FavoriteButton } from '@/components/favorites/FavoriteButton';
import { BodyTypeIcon } from '@/components/icons/BodyTypeIcon';
import { PromotionBadges } from '@/components/listing/PromotionBadges';
import { PromotionSparks } from '@/components/listing/PromotionEffects';
import { SmartPhoto } from '@/components/listing/SmartPhoto';
import { useTheme } from '@/contexts/ThemeContext';
import { formatEngine } from '@/lib/format-engine';
import { getActivePromotionBadges } from '@/lib/promotions';

interface ThemedHomeListingCardProps {
  item: ListingListItem;
  priority?: boolean;
  index?: number;
}

function formatPrice(raw: string | number, currency: string): string {
  const num = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(num)) return String(raw);
  const n = Math.round(num);
  const formatted = new Intl.NumberFormat('ru-RU').format(n);
  const sym = currency === 'RUB' ? '₽' : currency;
  return `${formatted} ${sym}`;
}

function formatMileage(km: number): string {
  if (km <= 0) return '—';
  return `${new Intl.NumberFormat('ru-RU').format(km)} км`;
}

/**
 * Плитка объявления для главной: фото сверху, цена/название/метаданные снизу.
 * На телефоне сетка двухколоночная — так восемь объявлений занимают четыре
 * ряда вместо восьми, и подборки ниже (города, марки, запчасти) видны раньше.
 */
export function ThemedHomeListingCard({
  item,
  priority = false,
  index = 0,
}: ThemedHomeListingCardProps) {
  const t = useTranslations('home.card');
  const tBody = useTranslations('search.enum.body');
  const { theme } = useTheme();
  const isMountains = theme === 'mountains';
  const href = `/listing/${item.shortId}`;
  // WebP-миниатюра воркера вместо исходника до 2400px — см. HomeListingCard.
  const cover = item.cover?.thumbUrl ?? item.cover?.url ?? null;
  const isNew = item.mileage < 1000 && item.year >= 2024;
  const engineLabel = formatEngine(item.engineVolume, item.enginePower);
  // Продвижения независимы: «Срочно» и «ТОП» рендерим оба. Данные могут прийти
  // из кэша — просроченные записи отбрасываем по until.
  const { topUntil, urgentUntil } = getActivePromotionBadges(item.promotions);
  const isTop = topUntil !== null;
  const isUrgent = urgentUntil !== null;
  const [hovered, setHovered] = useState(false);

  const accountingLabel =
    item.vehicleAccounting === 'KG_GTD'
      ? 'KG: ГТД'
      : item.vehicleAccounting === 'KG_TPO'
        ? 'KG: ТПО'
        : 'KG: квота';

  return (
    <div
      className="card-in group relative transition-transform duration-200 lg:hover:-translate-y-1"
      style={{ animationDelay: `${Math.min(index, 7) * 45}ms` }}
      data-promotion={isUrgent ? 'urgent' : isTop ? 'top' : undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <Link
        href={href}
        className={cn(
          'flex flex-col overflow-hidden rounded-xl bg-white',
          'shadow-xs ring-1 transition-shadow duration-200 active:scale-[0.99]',
          isMountains
            ? 'ring-theme-blue-200/70 lg:group-hover:shadow-md lg:group-hover:ring-theme-blue-300'
            : 'ring-neutral-200/70 lg:group-hover:shadow-md lg:group-hover:ring-brand-red-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
          isMountains ? 'focus-visible:ring-theme-blue-400' : 'focus-visible:ring-brand-red-500',
          // Стиль рамки взаимоисключающий: при обоих продвижениях приоритет у «Срочно».
          isUrgent ? 'promo-urgent ring-0' : isTop ? 'promo-top ring-0' : undefined,
        )}
      >
        <div
          className={cn(
            'card-shine relative aspect-[4/3] w-full overflow-hidden',
            isMountains
              ? 'bg-gradient-to-br from-theme-blue-100 to-theme-blue-200'
              : 'bg-gradient-to-br from-neutral-100 to-neutral-200',
          )}
        >
          {cover ? (
            <SmartPhoto
              src={cover}
              alt={item.title}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="absolute inset-0"
              imageClassName="transition-transform duration-300 lg:group-hover:scale-105"
              priority={priority}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1">
              <svg
                className={cn(
                  'h-6 w-6 lg:h-12 lg:w-12',
                  isMountains ? 'text-theme-blue-300' : 'text-neutral-300',
                )}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              <span
                className={cn(
                  'hidden text-xs font-medium lg:block',
                  isMountains ? 'text-theme-blue-400' : 'text-neutral-400',
                )}
              >
                {t('noPhoto')}
              </span>
            </div>
          )}
          {isTop || isUrgent ? (
            <div className="absolute left-1.5 top-1.5">
              <PromotionBadges topUntil={topUntil} urgentUntil={urgentUntil} />
            </div>
          ) : isNew ? (
            <div className="absolute left-1.5 top-1.5">
              <Badge
                variant="new"
                className="px-1.5 py-0.5 text-xs leading-none shadow-xs lg:shadow-sm"
              >
                {t('new')}
              </Badge>
            </div>
          ) : null}
          {item.vehicleAccounting && item.vehicleAccounting !== 'RU' ? (
            <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-warning-100 px-1.5 py-0.5 text-xs font-semibold leading-none text-warning-900 shadow-xs">
              {accountingLabel}
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-1 p-2.5 lg:gap-3 lg:p-4">
          <p
            className={cn(
              'text-base font-bold leading-none tnum lg:text-2xl lg:font-bold',
              isMountains ? 'text-theme-blue-700' : 'text-neutral-900',
            )}
          >
            {formatPrice(item.price, item.currency)}
          </p>
          <h3
            className={cn(
              'line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug lg:min-h-[3rem] lg:text-base lg:font-semibold lg:leading-tight',
              isMountains
                ? 'text-neutral-700 lg:text-neutral-800 lg:group-hover:text-theme-blue-600'
                : 'text-neutral-700 lg:text-neutral-800',
            )}
          >
            {item.title}
          </h3>
          {engineLabel ? (
            <p className="text-xs font-medium text-neutral-500 tnum lg:text-sm">{engineLabel}</p>
          ) : null}
          <div className="mt-auto flex flex-col gap-1 text-xs text-neutral-600 lg:gap-2 lg:text-sm">
            <div className="flex min-w-0 items-center gap-x-1.5">
              {item.bodyType ? (
                <BodyTypeIcon
                  type={item.bodyType}
                  size={16}
                  className={cn(
                    'hidden shrink-0 lg:block',
                    isMountains ? 'text-theme-blue-500' : 'text-neutral-400',
                  )}
                  aria-label={tBody(item.bodyType)}
                />
              ) : null}
              <span className="shrink-0 font-semibold text-neutral-700">{item.year}</span>
              {item.mileage > 0 ? (
                <>
                  <span aria-hidden className="shrink-0 text-neutral-300">
                    ·
                  </span>
                  <span className="truncate">{formatMileage(item.mileage)}</span>
                </>
              ) : null}
            </div>
            <div
              className={cn(
                'flex min-w-0 items-center gap-1',
                isMountains
                  ? 'lg:rounded-lg lg:bg-theme-green-50 lg:px-3 lg:py-2 lg:text-sm lg:font-semibold lg:text-theme-green-800'
                  : '',
              )}
            >
              <MapPin
                className={cn(
                  'h-3 w-3 shrink-0 lg:h-4 lg:w-4',
                  isMountains ? 'text-theme-blue-500' : 'text-brand-red-500',
                )}
                aria-hidden
              />
              <span className="truncate font-medium">{item.cityName}</span>
            </div>
          </div>
        </div>
      </Link>
      <PromotionSparks active={hovered && isUrgent} />
      <FavoriteButton shortId={item.shortId} className="absolute right-2 top-2 z-10" />
    </div>
  );
}
