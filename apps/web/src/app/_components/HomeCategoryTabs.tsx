'use client';

import type { CategoryCountDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { AllListingsIcon, categoryIconFor } from '@/components/icons/CategoryIcon';
import { ALL_CATEGORY_VISUAL, categoryVisual } from '@/components/icons/categoryStyles';

interface HomeCategoryTabsProps {
  categories: CategoryCountDto[];
}

/**
 * Быстрые переходы по категориям под поиском (десктоп). Раньше здесь были три
 * крупные плитки — они отодвигали ленту объявлений на пол-экрана. Компактные
 * чипы решают ту же задачу и оставляют объявления в первом экране.
 */
export function HomeCategoryTabs({ categories }: HomeCategoryTabsProps) {
  const t = useTranslations('home.mobile');
  const total = categories.reduce((sum, category) => sum + category.listingCount, 0);

  const tabs = [
    {
      key: 'all',
      slug: 'all',
      label: t('all'),
      href: '/search',
      Icon: AllListingsIcon,
      count: total,
      active: true,
    },
    ...categories.map((category) => ({
      key: category.id,
      slug: category.slug,
      label: category.name,
      href:
        category.slug === 'parts'
          ? '/parts'
          : `/search?categoryId=${encodeURIComponent(category.id)}`,
      Icon: categoryIconFor(category.slug),
      count: category.listingCount,
      active: false,
    })),
  ];

  return (
    <nav aria-label={t('categoriesAria')} className="mt-4 flex flex-wrap items-center gap-2">
      {tabs.map(({ key, slug, label, href, Icon, count, active }) => {
        const visual = active ? ALL_CATEGORY_VISUAL : categoryVisual(slug);

        return (
          <Link
            key={key}
            href={href}
            className={cn(
              'group inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-all duration-200 hover:-translate-y-0.5',
              active
                ? 'gradient-animated border-transparent bg-brand-gradient text-white shadow-xs'
                : cn('bg-white/80 text-neutral-800 backdrop-blur', visual.chip),
            )}
          >
            <Icon
              className={cn('h-5.5 w-5.5', active ? 'text-white' : visual.icon)}
              aria-hidden
            />
            {label}
            {count > 0 ? (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs tnum',
                  active ? 'bg-white/20 text-white' : cn('bg-white/80', visual.count),
                )}
              >
                {count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
