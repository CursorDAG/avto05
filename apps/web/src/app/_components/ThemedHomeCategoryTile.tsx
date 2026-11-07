'use client';

import type { CategoryCountDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { categoryIconFor } from '@/components/icons/CategoryIcon';
import { useThemedClasses } from '@/components/theme/ThemedSection';

interface ThemedHomeCategoryTileProps {
  category: CategoryCountDto;
}

export function ThemedHomeCategoryTile({ category }: ThemedHomeCategoryTileProps) {
  const { theme } = useThemedClasses();
  const isMountains = theme === 'mountains';

  if (isMountains) {
    // Новый дизайн для темы Mountains - вертикальные карточки с иконками
    return (
      <Link
        href={`/search?categoryId=${encodeURIComponent(category.id)}`}
        className={cn(
          'group flex flex-col items-center justify-center gap-3 rounded-xl',
          'bg-gradient-to-br from-theme-blue-50 to-white p-6',
          'border-2 border-theme-blue-200 shadow-lg',
          'transition-all duration-300',
          'hover:scale-105 hover:border-theme-blue-400 hover:shadow-lg hover:shadow-theme-blue-200/40',
          'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-theme-blue-300 focus-visible:ring-offset-2',
        )}
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-gradient-to-br from-theme-blue-500 to-theme-blue-600 shadow-lg transition-transform duration-300 group-hover:scale-110">
          <ArrowRight className="h-8 w-8 text-white" aria-hidden />
        </div>
        <div className="flex flex-col items-center gap-2">
          <h3 className="text-center text-base font-bold text-theme-blue-900">{category.name}</h3>
          <span className="rounded-full bg-theme-green-100 px-3 py-1 text-sm font-semibold text-theme-green-800 tnum">
            {category.listingCount}
          </span>
        </div>
      </Link>
    );
  }

  // Дефолтный дизайн (текущий красный)
  const Icon = categoryIconFor(category.slug);
  const badgeClasses = 'bg-brand-red-50 text-brand-red-600';
  const hoverClasses =
    'hover:border-brand-red-300 hover:bg-brand-red-50/60 hover:shadow-lg hover:-translate-y-1';
  const iconClasses = 'group-hover:text-brand-red-600';

  return (
    <Link
      href={`/search?categoryId=${encodeURIComponent(category.id)}`}
      className={cn(
        'group flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-md',
        'transition-all duration-medium ease-out-quart',
        hoverClasses,
      )}
    >
      <span className="category-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-accent-100 to-theme-green-100 text-brand-accent-700 shadow-xs">
        <Icon className="h-5.5 w-5.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex min-w-0 items-center gap-2">
          <h3 className="min-w-0 text-lg font-semibold text-neutral-900">{category.name}</h3>
          <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', badgeClasses)}>
            {category.listingCount}
          </span>
        </div>
      </div>
      <ArrowRight
        className={cn(
          'hidden h-5 w-5 shrink-0 text-neutral-400 transition-colors sm:block',
          iconClasses,
        )}
        aria-hidden
      />
    </Link>
  );
}
