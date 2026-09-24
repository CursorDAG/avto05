import type { ListingListItem } from '@avto05/types';
import { Badge, cn } from '@avto05/ui';
import { MapPin } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { BodyTypeIcon } from '@/components/icons/BodyTypeIcon';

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

export function HomeListingCard({ item, priority = false }: HomeListingCardProps) {
  const t = useTranslations('home.card');
  const tBody = useTranslations('search.enum.body');
  const href = `/listing/${item.shortId}`;
  const cover = item.cover?.url ?? null;
  const isNew = item.mileage < 1000 && item.year >= 2024;

  return (
    <Link
      href={href}
      className={cn(
        'group flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white',
        'shadow-xs transition-all duration-small ease-out-quart',
        'hover:-translate-y-px hover:shadow-md',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
        {cover ? (
          <Image
            src={cover}
            alt={item.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-transform duration-small ease-out-quart group-hover:scale-105"
            priority={priority}
            unoptimized
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-neutral-400">
            {t('noPhoto')}
          </div>
        )}
        {isNew ? (
          <Badge variant="new" className="absolute left-2 top-2">
            {t('new')}
          </Badge>
        ) : null}
        {item.vehicleAccounting && item.vehicleAccounting !== 'RU' ? (
          <span className="absolute right-2 top-2 rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900 shadow-sm">
            {item.vehicleAccounting === 'KG_GTD'
              ? 'KG: ГТД'
              : item.vehicleAccounting === 'KG_TPO'
                ? 'KG: ТПО'
                : 'KG: квота'}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xl font-bold text-neutral-900 tnum">
          {formatPrice(item.price, item.currency)}
        </p>
        <h3 className="line-clamp-2 text-base text-neutral-900">{item.title}</h3>
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
          {item.bodyType ? (
            <BodyTypeIcon
              type={item.bodyType}
              size={16}
              className="shrink-0 text-neutral-400"
              aria-label={tBody(item.bodyType)}
            />
          ) : null}
          <span>{item.year}</span>
          {item.mileage > 0 ? (
            <>
              <span aria-hidden>·</span>
              <span>{formatMileage(item.mileage)}</span>
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-1 text-sm text-neutral-500">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{item.cityName}</span>
        </div>
      </div>
    </Link>
  );
}
