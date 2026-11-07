import type { ListingListItem } from '@avto05/types';
import { Badge, cn } from '@avto05/ui';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { BodyTypeIcon } from '@/components/icons/BodyTypeIcon';
import { PromotionBadges } from '@/components/listing/PromotionBadges';
import { SmartPhoto } from '@/components/listing/SmartPhoto';
import { formatEngine } from '@/lib/format-engine';
import { getActivePromotionBadges } from '@/lib/promotions';

interface HomeListingCardProps {
  item: ListingListItem;
  priority?: boolean;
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
 * Плитка объявления: фото сверху, текст снизу. На мобильном используется
 * в сетке из двух колонок (поиск, похожие, продавец, запчасти).
 */
export function HomeListingCard({ item, priority = false }: HomeListingCardProps) {
  const t = useTranslations('home.card');
  const tBody = useTranslations('search.enum.body');
  const href = `/listing/${item.shortId}`;
  // thumbUrl — WebP-миниатюра из воркера (400px). URL — исходник до 2400px:
  // для плитки в сетке он избыточен, поэтому предпочитаем миниатюру.
  const cover = item.cover?.thumbUrl ?? item.cover?.url ?? null;
  const isNew = item.mileage < 1000 && item.year >= 2024;
  const engineLabel = formatEngine(item.engineVolume, item.enginePower);
  // Продвижения независимы: «Срочно» и «ТОП» рендерим оба. Кэш может отдать
  // просроченные записи, поэтому срок перепроверяем на текущий момент.
  const { topUntil, urgentUntil } = getActivePromotionBadges(item.promotions);
  const isTop = topUntil !== null;
  const isUrgent = urgentUntil !== null;

  return (
    <Link
      href={href}
      data-promotion={isUrgent ? 'urgent' : isTop ? 'top' : undefined}
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl bg-white',
        'shadow-xs ring-1 ring-neutral-200/70 transition-all duration-200 active:scale-[0.99]',
        'lg:hover:-translate-y-1 lg:hover:shadow-md lg:hover:ring-brand-red-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red-500 focus-visible:ring-offset-2',
        // Стиль рамки взаимоисключающий: при обоих продвижениях приоритет у «Срочно».
        isUrgent ? 'promo-urgent ring-0' : isTop ? 'promo-top ring-0' : undefined,
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-neutral-100 to-neutral-200">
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
              className="h-6 w-6 text-neutral-300 lg:h-12 lg:w-12"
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
            <span className="hidden text-xs font-medium text-neutral-400 lg:block">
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
          <span className="absolute right-1.5 top-1.5 rounded-sm bg-warning-100 px-1.5 py-0.5 text-xs font-semibold leading-none text-warning-900 shadow-xs">
            {item.vehicleAccounting === 'KG_GTD'
              ? 'KG: ГТД'
              : item.vehicleAccounting === 'KG_TPO'
                ? 'KG: ТПО'
                : 'KG: квота'}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-2.5 lg:gap-3 lg:p-4">
        <p className="text-base font-bold leading-none text-neutral-900 tnum lg:text-2xl lg:font-bold">
          {formatPrice(item.price, item.currency)}
        </p>
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug text-neutral-700 lg:min-h-[3rem] lg:text-base lg:font-semibold lg:leading-tight lg:text-neutral-800">
          {item.title}
        </h3>
        {engineLabel ? (
          <p className="text-xs font-medium text-neutral-500 tnum lg:text-sm">{engineLabel}</p>
        ) : null}
        <div className="mt-auto flex flex-col gap-1 text-xs text-neutral-500 lg:gap-2 lg:text-sm lg:text-neutral-600">
          <div className="flex min-w-0 items-center gap-x-1.5">
            {item.bodyType ? (
              <BodyTypeIcon
                type={item.bodyType}
                size={16}
                className="hidden shrink-0 text-neutral-400 lg:block"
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
          <div className="flex min-w-0 items-center gap-1">
            <MapPin className="h-3 w-3 shrink-0 text-brand-red-500 lg:h-4 lg:w-4" aria-hidden />
            <span className="truncate font-medium">{item.cityName}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
