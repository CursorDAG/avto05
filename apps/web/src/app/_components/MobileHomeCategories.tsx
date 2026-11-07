'use client';

import type { CategoryCountDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { AllListingsIcon, categoryIconFor } from '@/components/icons/CategoryIcon';
import { ALL_CATEGORY_VISUAL, categoryVisual } from '@/components/icons/categoryStyles';
import { useTheme } from '@/contexts/ThemeContext';

interface MobileHomeCategoriesProps {
  categories: CategoryCountDto[];
  partsHref?: string;
}

// Короткие подписи: «Автомобили с пробегом» в ярлык шириной ~76px не влезает.
const SHORT_LABEL_KEYS = {
  'cars-new': 'shortNew',
  'cars-used': 'shortUsed',
  parts: 'shortParts',
} as const;

function categoryHref(category: CategoryCountDto, partsHref: string | undefined): string {
  if (category.slug === 'parts' && partsHref) return partsHref;
  return `/search?categoryId=${encodeURIComponent(category.id)}`;
}

/**
 * Верх мобильной главной: ярлыки категорий (иконка + подпись + счётчик).
 * Мягкие «плавающие» иконки вместо рамок-пилюль: меньше визуального шума,
 * крупная зона нажатия, счётчик читается не мешая подписи.
 */
export function MobileHomeCategories({ categories, partsHref }: MobileHomeCategoriesProps) {
  const t = useTranslations('home.mobile');
  const { theme } = useTheme();
  const isMountains = theme === 'mountains';

  const tiles = [
    {
      key: 'all',
      label: t('all'),
      href: '/search',
      Icon: AllListingsIcon,
      count: null as number | null,
      active: true,
      visual: ALL_CATEGORY_VISUAL,
    },
    ...categories.map((category) => {
      const shortKey = SHORT_LABEL_KEYS[category.slug as keyof typeof SHORT_LABEL_KEYS];

      return {
        key: category.id,
        label: shortKey ? t(shortKey) : category.name,
        href: categoryHref(category, partsHref),
        Icon: categoryIconFor(category.slug),
        count: category.listingCount > 0 ? category.listingCount : null,
        active: false,
        visual: categoryVisual(category.slug),
      };
    }),
  ];

  return (
    <nav
      aria-label={t('categoriesAria')}
      className="container-content w-full pt-4 pb-1 lg:hidden"
      data-testid="mobile-home-categories"
    >
      <ul className="grid grid-cols-4 gap-2">
        {tiles.map(({ key, label, href, Icon, count, active, visual }) => (
          <li key={key}>
            <Link
              href={href}
              aria-current={active ? 'page' : undefined}
              className="group flex flex-col items-center gap-2 rounded-lg px-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              <span
                className={cn(
                  'relative flex h-12 w-12 items-center justify-center rounded-xl transition-all duration-200',
                  'group-hover:-translate-y-0.5 group-active:translate-y-0 group-active:scale-95',
                  active
                    ? isMountains
                      ? 'bg-theme-blue-600 text-white shadow-sm'
                      : 'bg-brand-gradient text-white shadow-sm'
                    : isMountains
                      ? 'bg-theme-blue-50 text-theme-blue-600 group-hover:bg-theme-blue-100'
                      : cn(visual.iconBg, 'group-hover:brightness-105'),
                )}
              >
                <Icon className="h-8.5 w-8.5" strokeWidth={1.75} aria-hidden />
                {count !== null ? (
                  <span
                    className={cn(
                      'absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none tnum',
                      'bg-white shadow-xs',
                      isMountains ? 'text-theme-blue-700' : visual.count,
                    )}
                  >
                    {count}
                  </span>
                ) : null}
              </span>
              <span
                className={cn(
                  'w-full truncate text-center text-xs leading-tight',
                  active
                    ? isMountains
                      ? 'font-semibold text-theme-blue-700'
                      : 'font-semibold text-brand-red-600'
                    : 'font-medium text-neutral-600',
                )}
              >
                {label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
