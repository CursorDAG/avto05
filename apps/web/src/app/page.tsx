import type {
  BrandDto,
  BrandPopularDto,
  CategoryCountDto,
  ListingListItem,
  RegionDto,
} from '@avto05/types';
import type { Metadata } from 'next';

import { HomeV2 } from './_components/home-v2/HomeV2';

import { hasNormalizedLogo } from '@/components/brand/BrandLogo';
import { publicEnv } from '@/lib/env';
import { serializeJsonLd } from '@/lib/json-ld';

// [W3] 60s ISR — лента и счётчики обновляются через Next revalidate; API-слой
// дополнительно отдаёт Cache-Control для сетевого кеша.
export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Купить и продать авто в Дагестане — Avto05.ru',
  description:
    'Региональная доска объявлений: авто в Махачкале, Каспийске, Хасавюрте, Дербенте и по всему Дагестану. Прямые продавцы, 1600+ населённых пунктов.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Avto05.ru — автомобили и запчасти в Дагестане',
    description:
      'Купить и продать авто в Махачкале, Каспийске, Хасавюрте, Дербенте. Прямые продавцы, без посредников. 1600+ населённых пунктов Дагестана и СКФО.',
    url: publicEnv.NEXT_PUBLIC_SITE_URL,
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Avto05.ru' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Avto05.ru — авто Дагестана и СКФО',
    description: 'Купить и продать авто в Махачкале и других городах Дагестана. Прямые продавцы.',
    images: ['/og-image.png'],
  },
};

// [W3] Node 19+ fetch резолвит `localhost` сначала в IPv6 (::1), а Fastify
// API слушает только 127.0.0.1 — замена делает серверный fetch надёжным в
// dev; на проде NEXT_PUBLIC_API_URL указывает на полный домен, замена no-op.
const apiBase = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '').replace(
  'http://localhost',
  'http://127.0.0.1',
);
const DEFAULT_REGION_ISO = 'RU-DA';
const FRESH_LIMIT = 12;
const POPULAR_BRANDS_LIMIT = 12;
const PREFERRED_BRAND_ORDER = [
  'lada',
  'changan',
  'toyota',
  'geely',
  'li auto',
  'li xiang',
  'lixiang',
  'лисян',
  'zeekr',
];
const HIDDEN_HOME_BRANDS = new Set(['honda', 'nissan', 'mazda', 'mitsubishi']);

function brandKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[()\s-]+/g, ' ');
}

function sortHomeBrands(items: BrandPopularDto[]): BrandPopularDto[] {
  return [...items].sort((a, b) => {
    const rank = (brand: BrandPopularDto) => {
      const keys = [brandKey(brand.name), brandKey(brand.slug)];
      const index = PREFERRED_BRAND_ORDER.findIndex((preferred) =>
        keys.includes(brandKey(preferred)),
      );
      return index === -1 ? PREFERRED_BRAND_ORDER.length : index;
    };
    return rank(a) - rank(b);
  });
}

interface ItemsResponse<T> {
  items: T[];
}

interface ListingListResponse {
  items: ListingListItem[];
  page: { nextCursor: string | null; limit: number };
}

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${apiBase}${path}`, {
      next: { revalidate },
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  // [perf] Главная больше не читает cookies на сервере — иначе маршрут всегда
  // dynamic и рендерится на каждый запрос. Персонализация витрины догружается
  // клиентским HomeShowcase, а страница живёт в ISR (revalidate = 60).
  const [regionsRes, brandsRes, popularBrandsRes, categoryCountsRes, freshRes] = await Promise.all([
    fetchJson<ItemsResponse<RegionDto>>('/catalog/regions'),
    fetchJson<ItemsResponse<BrandDto>>('/catalog/brands'),
    fetchJson<ItemsResponse<BrandPopularDto>>(
      `/catalog/brands/popular?limit=${POPULAR_BRANDS_LIMIT}`,
    ),
    fetchJson<ItemsResponse<CategoryCountDto>>('/catalog/categories/counts'),
    fetchJson<ListingListResponse>(`/listings?limit=${FRESH_LIMIT}&sort=DATE_DESC`),
  ]);

  // Если на этапе production-build API недоступен, fail build — иначе Next
  // пререндерит пустую главную и будет отдавать её до первой ревалидации.
  if (!freshRes && process.env.NEXT_PHASE === 'phase-production-build') {
    throw new Error('[home] API unavailable during build: refusing to prerender empty homepage');
  }

  const regions = regionsRes?.items ?? [];
  const brands = brandsRes?.items ?? [];
  const popularBrands = (popularBrandsRes?.items ?? []).filter(
    (b) => b.listingCount > 0 && !HIDDEN_HOME_BRANDS.has(brandKey(b.name)),
  );
  const catalogBrands = brands.filter((b) => !HIDDEN_HOME_BRANDS.has(brandKey(b.name)));
  const catalogByKey = new Map(
    catalogBrands.flatMap((b) => [[brandKey(b.name), b] as const, [brandKey(b.slug), b] as const]),
  );
  const preferredBrands = PREFERRED_BRAND_ORDER.map((name) => catalogByKey.get(brandKey(name)))
    .filter((b): b is BrandDto => Boolean(b))
    .map((b) => ({
      ...b,
      listingCount: popularBrands.find((p) => p.id === b.id)?.listingCount ?? 0,
    }));
  const otherCatalogBrands = catalogBrands
    .filter((b) => !preferredBrands.some((preferred) => preferred.id === b.id))
    .map((b) => ({
      ...b,
      listingCount: popularBrands.find((p) => p.id === b.id)?.listingCount ?? 0,
    }));
  // Виртуальные марки нужны только там, где их нет в каталоге: свои логотипы
  // без записи в БД. «Li Xiang» и «Li Auto» — одна марка (理想), поэтому
  // проверяем всю семью алиасов, иначе в ряду появляются две ячейки на одну марку.
  const hasCatalogBrand = (...keys: string[]): boolean =>
    keys.some((key) => catalogByKey.has(brandKey(key)));
  const virtualPreferredBrands: BrandPopularDto[] = [
    {
      id: 'home-lixiang',
      slug: 'lixiang',
      name: 'Li Xiang',
      logoUrl: null,
      popular: true,
      sortOrder: 0,
      listingCount: 0,
    },
    {
      id: 'home-zeekr',
      slug: 'zeekr',
      name: 'Zeekr',
      logoUrl: null,
      popular: true,
      sortOrder: 0,
      listingCount: 0,
    },
  ].filter((b) =>
    b.slug === 'lixiang'
      ? !hasCatalogBrand('li auto', 'li-xiang', 'lixiang', 'лисян')
      : !hasCatalogBrand(b.slug),
  );
  const brandTiles = sortHomeBrands(
    [...preferredBrands, ...virtualPreferredBrands, ...otherCatalogBrands, ...popularBrands]
      .filter((b, index, all) => all.findIndex((item) => item.id === b.id) === index)
      // Без логотипа ячейка осталась бы пустой — такой марке место не в ряду.
      .filter((b) => hasNormalizedLogo(b.slug))
      .slice(0, POPULAR_BRANDS_LIMIT),
  );
  const categoryCounts = categoryCountsRes?.items ?? [];
  const freshListings = freshRes?.items ?? [];

  const mainCategories = categoryCounts.filter((c) => !c.slug.includes('/'));
  const totalListings = mainCategories.reduce((sum, category) => sum + category.listingCount, 0);

  // JSON-LD для главной страницы: Organization + WebSite
  const jsonLdOrganization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Avto05.ru',
    url: publicEnv.NEXT_PUBLIC_SITE_URL,
    logo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/icons/icon-512.png`,
    description: 'Региональная доска объявлений автомобилей в Дагестане и СКФО',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Махачкала',
      addressRegion: 'Республика Дагестан',
      addressCountry: 'RU',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+7-8722-00-00-00',
      email: 'avto05@3k.su',
      contactType: 'customer service',
    },
    sameAs: ['https://vk.com/avto05', 'https://t.me/avto05'],
  };

  const jsonLdWebSite = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Avto05.ru',
    url: publicEnv.NEXT_PUBLIC_SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${publicEnv.NEXT_PUBLIC_SITE_URL}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLdOrganization) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLdWebSite) }}
      />

      <HomeV2
        regions={regions}
        brands={brands}
        brandTiles={brandTiles}
        categories={mainCategories}
        items={freshListings}
        totalListings={totalListings}
        defaultRegionIso={DEFAULT_REGION_ISO}
      />
    </>
  );
}
