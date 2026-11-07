'use client';

import type { ListingListItem } from '@avto05/types';
import Link from 'next/link';
import { useState } from 'react';

import styles from './HomeV2.module.css';

import { FavoriteButton } from '@/components/favorites/FavoriteButton';
import { CalendarIcon, GaugeIcon, PinIcon } from '@/components/listing/CardIcons';
import { PromotionBadges } from '@/components/listing/PromotionBadges';
import { PromotionSparks } from '@/components/listing/PromotionEffects';
import { PromotionTimer } from '@/components/listing/PromotionTimer';
import { SmartPhoto } from '@/components/listing/SmartPhoto';
import { formatEngine } from '@/lib/format-engine';
import { getActivePromotionBadges } from '@/lib/promotions';

interface ShowcaseCardProps {
  item: ListingListItem;
  priority?: boolean;
  index?: number;
}

function formatPrice(raw: string | number, currency: string): string {
  const num = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(num)) return String(raw);
  const sym = currency === 'RUB' ? '₽' : currency;
  return `${new Intl.NumberFormat('ru-RU').format(Math.round(num))} ${sym}`;
}

function formatMileage(km: number): string {
  return km > 0 ? `${new Intl.NumberFormat('ru-RU').format(km)} км` : '—';
}

/** Карточка витрины — структура и размеры 1:1 по макету. */
export function ShowcaseCard({ item, priority = false }: ShowcaseCardProps) {
  const [hovered, setHovered] = useState(false);
  const cover = item.cover?.thumbUrl ?? item.cover?.url ?? null;
  // Продвижения независимы: «Срочно» и «ТОП» могут быть активны одновременно.
  // Кэш может отдать просроченные записи — срок перепроверяем на рендере.
  const { topUntil, urgentUntil } = getActivePromotionBadges(item.promotions);
  const isTop = topUntil !== null;
  const isUrgent = urgentUntil !== null;
  const isNew = !isTop && !isUrgent && item.mileage < 1000 && item.year >= 2024;
  const engineLabel = formatEngine(item.engineVolume, item.enginePower);

  return (
    <div
      // h-full: сетка тянет обёртку на высоту ряда, карточка должна заполнить её
      // целиком, иначе карточки с меньшим числом строк «проваливаются» и рвут ряд.
      className="relative h-full"
      data-promotion={isUrgent ? 'urgent' : isTop ? 'top' : undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <Link
        prefetch={false}
        href={`/listing/${item.shortId}`}
        className={`${styles.card} ${isUrgent ? styles.cardUrgent : isTop ? styles.cardTop : ''}`}
      >
        <div className={styles.cardMedia}>
          {cover ? (
            <SmartPhoto
              src={cover}
              alt={item.title}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="absolute inset-0"
              priority={priority}
            />
          ) : null}
          {isTop || isUrgent ? (
            <span className={styles.cardBadge}>
              <PromotionBadges topUntil={topUntil} urgentUntil={urgentUntil} withTimer={false} />
            </span>
          ) : isNew ? (
            <span
              className={`${styles.cardBadge} rounded-md bg-warning-100 px-2 py-1 text-xs font-semibold text-warning-900`}
            >
              Новый
            </span>
          ) : null}
        </div>

        <div className={styles.cardBody}>
          <div className={styles.cardPrice}>{formatPrice(item.price, item.currency)}</div>
          <h3 className={styles.cardTitle}>{item.title}</h3>
          {/* Строка двигателя резервируется всегда: без неё карточки в ряду
              получают разную высоту и «деформируют» сетку. */}
          <div className={styles.cardEngine}>{engineLabel ?? ''}</div>
          <div className={styles.cardMeta}>
            <span>
              <CalendarIcon />
              {item.year}
            </span>
            {item.mileage > 0 ? (
              <span>
                <GaugeIcon />
                {formatMileage(item.mileage)}
              </span>
            ) : null}
          </div>
          <div className={styles.cardFoot}>
            <span>
              <PinIcon />
              {item.cityName}
            </span>
          </div>
        </div>
      </Link>

      {urgentUntil ? <PromotionTimer endsAt={urgentUntil} /> : null}
      <FavoriteButton
        shortId={item.shortId}
        className={`absolute right-3 z-10 ${isUrgent ? 'top-12' : 'top-3'}`}
      />
      <PromotionSparks active={hovered && isUrgent} />
    </div>
  );
}
