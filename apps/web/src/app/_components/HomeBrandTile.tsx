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

const LOCAL_LOGOS: Record<string, string> = {
  lexus: '/brand-logos/lexus.svg',
  'mercedes-benz': '/brand-logos/mercedes-benz.svg',
  lixiang: '/brand-logos/lixiang.svg',
  zeekr: '/brand-logos/zeekr.svg',
};

const LOCAL_LOGO_SLUGS = new Set([
  'audi',
  'bmw',
  'changan',
  'geely',
  'hyundai',
  'kia',
  'lada',
  'lexus',
  'mercedes-benz',
  'toyota',
  'volkswagen',
  'lixiang',
  'zeekr',
]);

function getInitials(name: string): string {
  const m = name.match(/[А-ЯЁA-Z]/);
  return m ? m[0] : name.charAt(0).toUpperCase();
}

interface HomeBrandTileProps {
  brand: BrandPopularDto;
}

// Все бренды — на одной серебряной «монете», emoji-заглушки обесцвечены: логотипы сами цветные,
// а сетка разноцветных кругов ломает палитру логотипа (красный/серебро/чёрный).
export function HomeBrandTile({ brand }: HomeBrandTileProps) {
  const t = useTranslations('home.brands');
  const slug = brand.slug.toLowerCase();
  const emoji = BRAND_EMOJIS[slug];
  const localLogo =
    LOCAL_LOGOS[slug] ?? (LOCAL_LOGO_SLUGS.has(slug) ? `/brand-logos/${slug}.svg` : undefined);

  return (
    <Link
      href={
        brand.id.startsWith('home-')
          ? `/search?q=${encodeURIComponent(brand.name)}`
          : `/search?brandId=${encodeURIComponent(brand.id)}`
      }
      className={cn(
        'group flex min-w-[120px] flex-col items-center justify-center gap-2 rounded-lg border border-neutral-200',
        'bg-white p-4 shadow-xs transition-all duration-small ease-out-quart',
        'hover:-translate-y-px hover:border-brand-red-200 hover:shadow-sm',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
      )}
    >
      <div
        className={cn(
          'flex h-12 w-12 items-center justify-center rounded-full bg-brand-silver-100 text-neutral-700',
          'ring-1 ring-inset ring-brand-silver-200 transition duration-small ease-out-quart',
          'group-hover:ring-brand-red-200',
        )}
      >
        {localLogo || brand.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={localLogo ?? brand.logoUrl ?? undefined}
            alt={brand.name}
            width={32}
            height={32}
            className={cn(
              'object-contain',
              ['geely', 'lixiang', 'zeekr', 'lexus', 'mercedes-benz'].includes(slug)
                ? 'h-6 w-10'
                : 'h-8 w-8',
            )}
            loading="lazy"
          />
        ) : emoji ? (
          <span className="text-2xl leading-none grayscale" aria-hidden>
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
