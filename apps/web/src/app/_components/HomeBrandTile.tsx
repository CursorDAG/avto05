import type { BrandPopularDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

// Эмодзи-заглушки брендов на случай отсутствия логотипа.
const BRAND_EMOJIS: Record<string, string> = {
  toyota: '🚗',
  hyundai: '🔵',
  kia: '🔵',
  'lada (ваз)': '🟢',
  volkswagen: '🔵',
  bmw: '🔵',
  'mercedes-benz': '⭐',
  honda: '🔴',
  nissan: '🔴',
  renault: '🟡',
  haval: '🔴',
  chery: '🔴',
  geely: '🔵',
  ford: '🔵',
  mitsubishi: '🔴',
};

const BRAND_COLORS: Record<string, string> = {
  toyota: 'bg-red-50 text-red-600',
  hyundai: 'bg-blue-50 text-blue-600',
  kia: 'bg-blue-50 text-blue-600',
  'lada (ваз)': 'bg-green-50 text-green-600',
  volkswagen: 'bg-blue-50 text-blue-600',
  bmw: 'bg-sky-50 text-sky-600',
  'mercedes-benz': 'bg-gray-50 text-gray-700',
  honda: 'bg-red-50 text-red-600',
  nissan: 'bg-red-50 text-red-600',
  renault: 'bg-yellow-50 text-yellow-700',
  haval: 'bg-red-50 text-red-600',
  chery: 'bg-red-50 text-red-600',
  geely: 'bg-blue-50 text-blue-600',
  ford: 'bg-blue-50 text-blue-600',
  mitsubishi: 'bg-red-50 text-red-600',
};

function getInitials(name: string): string {
  const m = name.match(/[А-ЯЁA-Z]/);
  return m ? m[0] : name.charAt(0).toUpperCase();
}

interface HomeBrandTileProps {
  brand: BrandPopularDto;
}

export function HomeBrandTile({ brand }: HomeBrandTileProps) {
  const t = useTranslations('home.brands');
  const slug = brand.slug.toLowerCase();
  const emoji = BRAND_EMOJIS[slug];
  const colorClass = BRAND_COLORS[slug] ?? 'bg-neutral-50 text-neutral-600';

  return (
    <Link
      href={`/search?brandId=${encodeURIComponent(brand.id)}`}
      className={cn(
        'group flex min-w-[120px] flex-col items-center justify-center gap-2 rounded-lg border border-neutral-200',
        'bg-white p-4 shadow-xs transition-all duration-small ease-out-quart',
        'hover:-translate-y-px hover:border-brand-red-200 hover:shadow-sm',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
      )}
    >
      <div className={cn('flex h-12 w-12 items-center justify-center rounded-full', colorClass)}>
        {brand.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={brand.logoUrl}
            alt={brand.name}
            width={32}
            height={32}
            className="h-8 w-8 object-contain"
            loading="lazy"
          />
        ) : emoji ? (
          <span className="text-2xl leading-none" aria-hidden>
            {emoji}
          </span>
        ) : (
          <span className="text-lg font-bold leading-none">{getInitials(brand.name)}</span>
        )}
      </div>
      <span className="text-sm font-medium text-neutral-900">{brand.name}</span>
      <span className="text-xs text-neutral-500 tnum">
        {t('countShort', { count: brand.listingCount })}
      </span>
    </Link>
  );
}
