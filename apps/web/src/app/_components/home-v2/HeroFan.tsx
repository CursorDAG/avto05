'use client';

import type { ListingListItem } from '@avto05/types';
import Image from 'next/image';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';

import styles from './HomeV2.module.css';

import { getActivePromotionBadges } from '@/lib/promotions';

interface HeroFanProps {
  items: ListingListItem[];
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

type Promo = 'urgent' | 'top' | 'verified';

const PROMO_LABEL: Record<Promo, string> = {
  urgent: 'Срочно',
  top: 'ТОП',
  verified: 'Проверено',
};

const PROMO_CLASS: Record<Promo, string> = {
  urgent: 'promo-badge promo-badge--hot',
  top: 'promo-badge promo-badge--top',
  verified: 'promo-badge promo-badge--verified',
};

/** Масть карточки повторяет её промо-статус: черви — срочно, бубны — ТОП, пики — обычная. */
const PROMO_SUIT: Record<Promo, string> = {
  urgent: '\u2665',
  top: '\u2666',
  verified: '\u2660',
};

const PROMO_WEIGHT: Record<Promo, number> = { verified: 0, top: 1, urgent: 2 };

interface Pose {
  /** Сдвиг по горизонтали в долях ширины карты. */
  x: string;
  /** Сдвиг по вертикали в долях высоты карты — даёт дугу «руки». */
  y: string;
  /** Наклон карты. */
  r: string;
}

/** Карты лежат друг на друге веером: левая уходит ниже и сильнее наклонена. */
const POSE_LEFT: Pose = { x: '-76%', y: '6%', r: '-13deg' };
const POSE_CENTER: Pose = { x: '0%', y: '3%', r: '-5deg' };
const POSE_RIGHT: Pose = { x: '76%', y: '0%', r: '2deg' };
const POSE_LEFT_SOFT: Pose = { x: '-40%', y: '4%', r: '-8deg' };
const POSE_RIGHT_SOFT: Pose = { x: '40%', y: '0%', r: '3deg' };

type Slot = 'left' | 'center' | 'right';

function layoutFor(count: number): { pose: Pose; slot: Slot }[] {
  if (count >= 3) {
    return [
      { pose: POSE_LEFT, slot: 'left' },
      { pose: POSE_CENTER, slot: 'center' },
      { pose: POSE_RIGHT, slot: 'right' },
    ];
  }
  if (count === 2) {
    return [
      { pose: POSE_LEFT_SOFT, slot: 'left' },
      { pose: POSE_RIGHT_SOFT, slot: 'right' },
    ];
  }
  return [{ pose: POSE_RIGHT, slot: 'right' }];
}

function promotionOf(item: ListingListItem): Promo {
  const { topUntil, urgentUntil } = getActivePromotionBadges(item.promotions);
  // Доминирующее продвижение: «Срочно» сильнее «ТОП», иначе — обычная карта.
  if (urgentUntil) return 'urgent';
  if (topUntil) return 'top';
  return 'verified';
}

function poseVars(pose: Pose): CSSProperties {
  return { '--fx': pose.x, '--fy': pose.y, '--fr': pose.r } as CSSProperties;
}

/**
 * Hero-веер карточек: три объявления лежат друг на друге, как карты в руке.
 * Наведение поднимает карту над веером и выводит её на передний план.
 */
export function HeroFan({ items }: HeroFanProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  // самая сильная карта ложится сверху и справа — там она ничем не перекрыта
  const ranked = [...items]
    .sort((a, b) => PROMO_WEIGHT[promotionOf(b)] - PROMO_WEIGHT[promotionOf(a)])
    .slice(0, 3);
  const ordered = ranked.slice().reverse();
  const layout = layoutFor(ordered.length);

  if (ordered.length === 0) return null;

  return (
    <div className={styles.fan} onMouseLeave={() => setActiveIndex(null)}>
      {ordered.map((item, index) => {
        const { pose, slot } = layout[index] ?? layout[layout.length - 1]!;
        const cover = item.cover?.thumbUrl ?? item.cover?.url ?? null;
        const promo = promotionOf(item);
        const isActive = activeIndex === index;

        return (
          <Link
            key={item.id}
            prefetch={false}
            href={`/listing/${item.shortId}`}
            className={styles.fanCard}
            data-slot={slot}
            data-active={isActive || undefined}
            style={{ ...poseVars(pose), zIndex: isActive ? 40 : 10 + index }}
            onMouseEnter={() => setActiveIndex(index)}
            onFocus={() => setActiveIndex(index)}
            onBlur={() => setActiveIndex(null)}
          >
            <span className={styles.fanFace} data-suit={promo}>
              <span className={styles.fanMedia}>
                {cover ? (
                  <Image
                    src={cover}
                    alt={item.title}
                    fill
                    sizes="(max-width: 900px) 0px, 280px"
                    className="object-cover"
                    priority={index === ordered.length - 1}
                  />
                ) : null}
                <span className={`promo-badge ${PROMO_CLASS[promo]} ${styles.fanBadge}`}>
                  {PROMO_LABEL[promo]}
                </span>
              </span>

              <span className={styles.fanBody}>
                <span className={styles.fanTitle}>{item.title}</span>
                <span className={styles.fanMeta}>
                  {item.year} · {formatMileage(item.mileage)} · {item.cityName}
                </span>
                <span className={styles.fanPrice}>{formatPrice(item.price, item.currency)}</span>
              </span>

              <span className={styles.fanSuit} aria-hidden>
                {PROMO_SUIT[promo]}
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
