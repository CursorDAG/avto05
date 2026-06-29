import type { CategoryCountDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { Car, Sparkles } from 'lucide-react';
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
        'group relative flex items-center gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 sm:px-5',
        'shadow-xs transition-all duration-small ease-out-quart',
        'hover:-translate-y-px hover:shadow-md',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
        ring,
      )}
    >
      <div className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', accent)}>
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-semibold text-neutral-900 sm:text-lg">{title}</span>
        <span className="text-xs text-neutral-500 tnum sm:text-sm">
          {t('count', { count: category.listingCount })}
        </span>
      </div>
    </Link>
  );
}
