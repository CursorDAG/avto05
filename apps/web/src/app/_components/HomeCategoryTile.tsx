import type { CategoryCountDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { ArrowUpRight, Car, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

interface HomeCategoryTileProps {
  category: CategoryCountDto;
}

// [W3] Иконка и палитра выбираются по slug: cars-new — акцентная красная,
// cars-used — тихая серая. Для других категорий (на будущее) — нейтральный fallback.
function styleFor(slug: string): {
  icon: typeof Car;
  accent: string;
  ring: string;
} {
  if (slug === 'cars-new') {
    return {
      icon: Sparkles,
      accent: 'bg-brand-red-50 text-brand-red-600',
      ring: 'hover:border-brand-red-200',
    };
  }
  return {
    icon: Car,
    accent: 'bg-neutral-100 text-neutral-700',
    ring: 'hover:border-neutral-300',
  };
}

export function HomeCategoryTile({ category }: HomeCategoryTileProps) {
  const t = useTranslations('home.categories');
  const { icon: Icon, accent, ring } = styleFor(category.slug);

  // [W13] Используем category.name из API вместо хардкода — поддерживает любые категории
  const title = category.name;

  return (
    <Link
      href={`/search?categoryId=${encodeURIComponent(category.id)}`}
      className={cn(
        // На 360px в grid-cols-3 плитке ~99px: горизонтальная раскладка иконка+текст+стрелка
        // не помещается и вылезает за экран, поэтому до sm — столбик без стрелки.
        'group relative flex min-h-[88px] flex-col items-start gap-2 rounded-xl border border-neutral-200 bg-white p-4 shadow-md sm:flex-row sm:items-center sm:gap-3 sm:px-5',
        'transition-all duration-medium ease-out-quart',
        'hover:border-brand-red-300 hover:bg-brand-red-50/60 hover:shadow-lg hover:-translate-y-1',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red-500 focus-visible:ring-offset-2',
        ring,
      )}
    >
      <div
        className={cn(
          'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg',
          accent,
        )}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="flex w-full min-w-0 flex-1 flex-col">
        <span className="hyphens-auto break-words text-sm font-bold leading-tight text-neutral-900 sm:text-lg">
          {title}
        </span>
        <span className="text-xs font-medium text-neutral-600 tnum sm:text-sm">
          {t('count', { count: category.listingCount })}
        </span>
      </div>
      <ArrowUpRight
        className="hidden h-5 w-5 shrink-0 text-neutral-400 transition-colors group-hover:text-brand-red-600 sm:block"
        aria-hidden
      />
    </Link>
  );
}
