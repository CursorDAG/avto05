import type { ListingDto } from '@avto05/types';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { DescriptionBlock } from './_components/DescriptionBlock';
import { LazyPriceHistory, LazyRecentlyViewed } from './_components/LazyListingSections';
import { LocationBlock } from './_components/LocationBlock';
import { MobilePriceBar } from './_components/MobilePriceBar';
import { PartsBlocks } from './_components/PartsBlocks';
import { PhotoGallery } from './_components/PhotoGallery';
import { PriceCard } from './_components/PriceCard';
import { SellerCard } from './_components/SellerCard';
import { SimilarListings } from './_components/SimilarListings';
import { SpecsTable } from './_components/SpecsTable';

import { CompareButton } from '@/components/compare/CompareButton';
import { ListingHistoryTracker } from '@/components/listing/ListingHistoryTracker';
import { ListingViewTracker } from '@/components/listing/ListingViewTracker';
import { ReportButton } from '@/components/listing/ReportButton';
import { RecentlyViewedTracker } from '@/components/recently-viewed/RecentlyViewedTracker';
import { fetchListingByShortIdServer } from '@/lib/api/listings';
import { publicEnv } from '@/lib/env';
import { formatVolume } from '@/lib/format-engine';
import { serializeJsonLd } from '@/lib/json-ld';

// Объявление — публичная страница и ядро SEO: отдаём её из ISR-кэша на 60 секунд,
// чтобы не рендерить на каждый запрос (раньше ответ шёл с Cache-Control: no-store).
export const revalidate = 60;

// Без generateStaticParams динамический сегмент рендерится на каждый запрос и
// revalidate не применяется. Предгенерируем последние объявления, остальные
// создаются по требованию и кэшируются (dynamicParams по умолчанию true).
export async function generateStaticParams(): Promise<Array<{ shortId: string }>> {
  const apiBase = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '').replace(
    'http://localhost',
    'http://127.0.0.1',
  );
  try {
    const res = await fetch(`${apiBase}/listings?limit=100&sort=DATE_DESC`, {
      headers: { accept: 'application/json' },
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items: Array<{ shortId: string }> };
    return data.items.map((item) => ({ shortId: item.shortId }));
  } catch {
    return [];
  }
}

interface ListingPageProps {
  params: Promise<{ shortId: string }>;
}

function formatPriceForMeta(raw: string | number, currency: string): string {
  const num = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(num)) return String(raw);
  const n = Math.round(num);
  const formatted = new Intl.NumberFormat('ru-RU').format(n);
  const sym = currency === 'RUB' ? '₽' : currency;
  return `${formatted} ${sym}`;
}

function buildHeading(listing: ListingDto): string {
  const parts: string[] = [];
  if (listing.brandName) parts.push(listing.brandName);
  if (listing.modelName) parts.push(listing.modelName);
  if (listing.year !== null) parts.push(String(listing.year));
  if (parts.length === 0) return listing.title;
  return parts.join(' ');
}

export async function generateMetadata({ params }: ListingPageProps): Promise<Metadata> {
  const { shortId } = await params;
  let listing: ListingDto | null = null;
  try {
    const result = await fetchListingByShortIdServer(shortId);
    listing = result.data;
  } catch {
    return {
      title: `Объявление ${shortId}`,
      alternates: { canonical: `/listing/${shortId}` },
    };
  }

  if (!listing) {
    return {
      title: 'Объявление не найдено',
      robots: { index: false, follow: false },
      alternates: { canonical: `/listing/${shortId}` },
    };
  }

  const heading = buildHeading(listing);
  const priceLabel = formatPriceForMeta(listing.price, listing.currency);
  // Бренд дописывает title.template из layout; openGraph шаблон не наследует.
  const title = `${heading} — ${priceLabel}`;
  const description = (listing.description ?? '').slice(0, 160).replace(/\s+/g, ' ').trim();
  const cover = listing.photos[0]?.url ?? null;

  return {
    title,
    description,
    alternates: { canonical: `/listing/${shortId}` },
    openGraph: {
      title: `${title} | Avto05.ru`,
      description,
      url: `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')}/listing/${shortId}`,
      type: 'website',
      images: cover
        ? [{ url: cover }]
        : [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Avto05.ru' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title}`,
      description,
      images: cover ? [cover] : ['/og-image.png'],
    },
    ...(listing.status !== 'PUBLISHED' ? { robots: { index: false, follow: false } } : {}),
  };
}

const SITE_URL = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');

// schema.org/Google ждут канонические английские значения, а не enum из БД.
const TRANSMISSION_SCHEMA: Record<string, string> = {
  MANUAL: 'Manual',
  AUTOMATIC: 'Automatic',
  ROBOT: 'Automated Manual',
  CVT: 'CVT',
};

const FUEL_SCHEMA: Record<string, string> = {
  PETROL: 'Gasoline',
  DIESEL: 'Diesel',
  HYBRID: 'Hybrid',
  ELECTRIC: 'Electric',
  GAS_LPG: 'LPG',
  GAS_CNG: 'CNG',
};

function absoluteUrl(path: string): string {
  return path.startsWith('http') ? path : `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

function buildJsonLd(listing: ListingDto): Record<string, unknown> {
  const url = `${SITE_URL}/listing/${listing.shortId}`;
  const images = listing.photos.map((photo) => absoluteUrl(photo.url));
  const offers: Record<string, unknown> = {
    '@type': 'Offer',
    url,
    price: Number.parseFloat(listing.price),
    priceCurrency: listing.currency,
    availability: 'https://schema.org/InStock',
    itemCondition:
      listing.mileage !== null && listing.mileage > 0
        ? 'https://schema.org/UsedCondition'
        : 'https://schema.org/NewCondition',
    seller: { '@type': 'Organization', name: 'Avto05.ru', url: SITE_URL },
  };

  const kind = (listing as unknown as { kind?: string }).kind;
  if (kind === 'PART' || kind === 'WHEEL') {
    const partNumber = (listing as unknown as { partNumber?: string | null }).partNumber;
    const partBrand = (listing as unknown as { partBrand?: string | null }).partBrand;
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: listing.title,
      description: listing.description.slice(0, 500),
      url,
      ...(partNumber ? { sku: partNumber, mpn: partNumber } : {}),
      ...(partBrand ? { brand: { '@type': 'Brand', name: partBrand } } : {}),
      ...(images.length ? { image: images } : {}),
      offers,
    };
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'Vehicle',
    name: buildHeading(listing),
    description: listing.description.slice(0, 500),
    url,
    ...(images.length ? { image: images } : {}),
    ...(listing.brandName ? { brand: { '@type': 'Brand', name: listing.brandName } } : {}),
    ...(listing.modelName ? { model: listing.modelName } : {}),
    ...(listing.generationName ? { vehicleConfiguration: listing.generationName } : {}),
    ...(listing.engineVolume || listing.enginePower
      ? {
          vehicleEngine: {
            '@type': 'EngineSpecification',
            ...(listing.engineVolume
              ? {
                  engineDisplacement: {
                    '@type': 'QuantitativeValue',
                    value: listing.engineVolume,
                    unitCode: 'LTR',
                  },
                }
              : {}),
            ...(listing.enginePower
              ? {
                  enginePower: {
                    '@type': 'QuantitativeValue',
                    value: listing.enginePower,
                    unitText: 'л.с.',
                  },
                }
              : {}),
          },
        }
      : {}),
    ...(listing.year !== null ? { vehicleModelDate: String(listing.year) } : {}),
    ...(listing.mileage !== null
      ? {
          mileageFromOdometer: {
            '@type': 'QuantitativeValue',
            value: listing.mileage,
            unitCode: 'KMT',
          },
        }
      : {}),
    ...(listing.color ? { color: listing.color } : {}),
    ...(listing.transmission
      ? { vehicleTransmission: TRANSMISSION_SCHEMA[listing.transmission] ?? 'Automatic' }
      : {}),
    ...(listing.fuelType ? { fuelType: FUEL_SCHEMA[listing.fuelType] ?? 'Gasoline' } : {}),
    offers,
  };
}

export default async function ListingPage({ params }: ListingPageProps) {
  const { shortId } = await params;
  const result = await fetchListingByShortIdServer(shortId);
  if (!result.data) notFound();
  const listing = result.data;

  const t = await getTranslations('listing.detail');
  const tStats = await getTranslations('listing.detail.stats');
  const tSpecs = await getTranslations('listing.detail.specs');
  const tTrans = await getTranslations('listing.create.enum.transmission');
  const tFuel = await getTranslations('listing.create.enum.fuelType');

  const heading = buildHeading(listing);
  const specLine = [
    listing.generationName,
    listing.engineVolume
      ? tSpecs('engineVolumeUnit', { value: formatVolume(listing.engineVolume) })
      : null,
    listing.enginePower ? tSpecs('enginePowerUnit', { value: String(listing.enginePower) }) : null,
    listing.transmission ? tTrans(listing.transmission) : null,
    listing.fuelType ? tFuel(listing.fuelType) : null,
  ]
    .filter((value): value is string => Boolean(value))
    .join(' · ');
  const isUsed = listing.mileage !== null && listing.mileage > 0;
  const isDraft = listing.status !== 'PUBLISHED';
  const jsonLd = buildJsonLd(listing);
  const shareUrl = `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')}/listing/${shortId}`;

  const publishedAt = listing.publishedAt
    ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(
        new Date(listing.publishedAt),
      )
    : null;

  return (
    <div className="container-content py-6 pb-24 lg:py-10 lg:pb-12">
      <ListingViewTracker
        listingId={shortId}
        categoryId={listing.categoryId}
        price={listing.price}
      />
      <ListingHistoryTracker
        brandId={listing.brandId}
        modelId={listing.modelId}
        categoryId={listing.categoryId}
        regionId={listing.regionId}
        cityId={listing.cityId}
        price={listing.price}
      />
      <RecentlyViewedTracker listingId={shortId} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <nav aria-label="breadcrumb" className="mb-3 text-sm text-neutral-500">
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <li>
            <Link href="/" className="hover:text-neutral-700">
              {t('breadcrumb.home')}
            </Link>
          </li>
          <li aria-hidden className="text-neutral-300">
            ›
          </li>
          <li>
            <Link
              href={isUsed ? '/search?categorySlug=used' : '/search?categorySlug=new'}
              className="hover:text-neutral-700"
            >
              {isUsed ? t('breadcrumb.used') : t('breadcrumb.new')}
            </Link>
          </li>
          {listing.brandName ? (
            <>
              <li aria-hidden className="text-neutral-300">
                ›
              </li>
              <li>
                <Link
                  href={`/search?brandId=${encodeURIComponent(listing.brandId ?? '')}`}
                  className="hover:text-neutral-700"
                >
                  {listing.brandName}
                </Link>
              </li>
            </>
          ) : null}
          {listing.modelName ? (
            <>
              <li aria-hidden className="text-neutral-300">
                ›
              </li>
              <li>
                <Link
                  href={`/search?modelId=${encodeURIComponent(listing.modelId ?? '')}`}
                  className="hover:text-neutral-700"
                >
                  {listing.modelName}
                </Link>
              </li>
            </>
          ) : null}
          <li aria-hidden className="text-neutral-300">
            ›
          </li>
          <li className="font-medium text-neutral-700">{listing.shortId}</li>
        </ol>
      </nav>

      <header className="mb-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
          <div className="min-w-0 flex-1">
            {isDraft ? (
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-warning-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-warning-800">
                {t('draftBadge')}
              </div>
            ) : null}
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900 sm:text-4xl">
              {heading}
            </h1>
            {specLine ? (
              <p className="mt-1.5 text-sm font-medium text-neutral-700">{specLine}</p>
            ) : null}
            <p className="mt-1 max-w-2xl text-base text-neutral-600">{listing.title}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
              {publishedAt ? <span>{t('publishedAt', { date: publishedAt })}</span> : null}
              <span>{tStats('views', { count: listing.viewsCount })}</span>
              <span>{tStats('favorites', { count: listing.favoritesCount })}</span>
            </div>
            {isDraft ? (
              <p className="mt-2 max-w-xl rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-900">
                {t('draftHint')}
              </p>
            ) : null}
          </div>
          <div className="shrink-0">
            <CompareButton listingId={shortId} />
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <PhotoGallery photos={listing.photos} title={heading} />
          <div id="price-card" className="lg:hidden">
            <PriceCard
              listingId={listing.id}
              listingShortId={listing.shortId}
              price={listing.price}
              currency={listing.currency}
              isNegotiable={listing.isNegotiable}
              isExchange={listing.isExchange}
              customsCleared={listing.customsCleared}
              shareUrl={shareUrl}
              shareTitle={heading}
              hasContactPhone={listing.hasContactPhone}
              contactPhoneVerified={listing.contactPhoneVerified}
            />
          </div>
          <SpecsTable listing={listing} />
          {/* [track-W13] Parts blocks: condition / originality / partNumber / compatibility / wheel params */}
          <PartsBlocks listing={listing as never} />
          <DescriptionBlock description={listing.description} />
          <LazyPriceHistory listingId={shortId} />
          <LocationBlock
            cityName={listing.cityName}
            regionName={listing.regionName}
            address={listing.address ?? null}
            lat={listing.lat ?? null}
            lng={listing.lng ?? null}
          />
          <div className="lg:hidden">
            <SellerCard authorId={listing.authorId} />
          </div>
        </div>
        <aside className="hidden flex-col gap-4 lg:sticky lg:top-24 lg:flex lg:self-start">
          <PriceCard
            listingId={listing.id}
            listingShortId={listing.shortId}
            price={listing.price}
            currency={listing.currency}
            isNegotiable={listing.isNegotiable}
            isExchange={listing.isExchange}
            customsCleared={listing.customsCleared}
            shareUrl={shareUrl}
            shareTitle={heading}
            hasContactPhone={listing.hasContactPhone}
            contactPhoneVerified={listing.contactPhoneVerified}
          />
          <SellerCard authorId={listing.authorId} />
        </aside>
      </div>

      {!isDraft ? (
        <div className="mt-4 flex justify-end border-t border-neutral-100 pt-3">
          <ReportButton targetType="LISTING" targetId={listing.id} />
        </div>
      ) : null}

      <div className="mt-10">
        <SimilarListings listingId={listing.id} />
      </div>

      <LazyRecentlyViewed className="mt-10" />

      <MobilePriceBar price={listing.price} currency={listing.currency} />
    </div>
  );
}
