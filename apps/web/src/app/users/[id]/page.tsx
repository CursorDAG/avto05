import type {
  DealerType,
  ListingListItem,
  PaginationMeta,
  ReviewDto,
  SellerBadgeDto,
  RatingSummaryDto,
} from '@avto05/types';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

// [track-W14] dealer-type-badge
import { DealerTypeBadge } from '../../../components/dealer/DealerTypeBadge';
import { BadgeList } from '../../../components/reviews/BadgeList';
import { RatingDistribution } from '../../../components/reviews/RatingDistribution';
import { ReviewsListWithViewer } from '../../../components/reviews/ReviewsListWithViewer';
import { Stars } from '../../../components/reviews/Stars';
import { publicEnv } from '../../../lib/env';

import { SellerListingsTabs } from './_components/SellerListingsTabs';

interface ProfileResponse {
  id: string;
  name: string;
  avatarUrl: string | null;
  rating: number;
  reviewsCount: number;
  isDealer: boolean;
  region: string | null;
  city: string | null;
  createdAt: string;
  badges: SellerBadgeDto[];
  ratingSummary: RatingSummaryDto;
  dealerType?: DealerType | null;
}

interface ReviewListResponse {
  items: ReviewDto[];
  page: PaginationMeta;
}

interface ListingsListResponse {
  items: ListingListItem[];
  page: PaginationMeta;
}

const REVIEWS_PREVIEW_LIMIT = 5;
const LISTINGS_PREVIEW_LIMIT = 12;

// На Windows Node 18+ fetch резолвит "localhost" в ::1, dev-API биндится только
// на IPv4 → ECONNREFUSED. Подменяем localhost → 127.0.0.1 только для server fetch.
function getServerApiBase(): string {
  const raw = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return raw.replace(/^(https?:\/\/)localhost(?=[:/])/i, '$1127.0.0.1');
}

async function fetchProfile(id: string): Promise<ProfileResponse | null> {
  const apiBase = getServerApiBase();
  let res: Response;
  try {
    res = await fetch(`${apiBase}/users/${encodeURIComponent(id)}`, {
      next: { revalidate: 30 },
      headers: { 'x-client': 'web-ssr' },
    });
  } catch (err) {
    throw new Error(`profile fetch failed (network): ${(err as Error).message}`);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`profile fetch failed: ${res.status}`);
  return (await res.json()) as ProfileResponse;
}

async function fetchReviews(id: string): Promise<ReviewListResponse> {
  const apiBase = getServerApiBase();
  try {
    const res = await fetch(
      `${apiBase}/users/${encodeURIComponent(id)}/reviews?limit=${REVIEWS_PREVIEW_LIMIT}`,
      {
        next: { revalidate: 30 },
        headers: { 'x-client': 'web-ssr' },
      },
    );
    if (!res.ok) {
      return { items: [], page: { nextCursor: null, limit: REVIEWS_PREVIEW_LIMIT } };
    }
    return (await res.json()) as ReviewListResponse;
  } catch {
    return { items: [], page: { nextCursor: null, limit: REVIEWS_PREVIEW_LIMIT } };
  }
}

async function fetchListings(id: string): Promise<ListingsListResponse> {
  const apiBase = getServerApiBase();
  try {
    const res = await fetch(
      `${apiBase}/users/${encodeURIComponent(id)}/listings?limit=${LISTINGS_PREVIEW_LIMIT}`,
      {
        next: { revalidate: 60 },
        headers: { 'x-client': 'web-ssr' },
      },
    );
    if (!res.ok) {
      return { items: [], page: { nextCursor: null, limit: LISTINGS_PREVIEW_LIMIT } };
    }
    return (await res.json()) as ListingsListResponse;
  } catch {
    return { items: [], page: { nextCursor: null, limit: LISTINGS_PREVIEW_LIMIT } };
  }
}

// [track-W13] Параллельный фетч parts-листингов через generic /listings?authorId.
async function fetchPartsListings(id: string): Promise<ListingsListResponse> {
  const apiBase = getServerApiBase();
  try {
    const res = await fetch(
      `${apiBase}/listings?authorId=${encodeURIComponent(id)}&kind=PART&limit=${LISTINGS_PREVIEW_LIMIT}`,
      { next: { revalidate: 60 }, headers: { 'x-client': 'web-ssr' } },
    );
    if (!res.ok) {
      return { items: [], page: { nextCursor: null, limit: LISTINGS_PREVIEW_LIMIT } };
    }
    return (await res.json()) as ListingsListResponse;
  } catch {
    return { items: [], page: { nextCursor: null, limit: LISTINGS_PREVIEW_LIMIT } };
  }
}

export async function generateMetadata(props: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await props.params;
  let profile: ProfileResponse | null = null;
  try {
    profile = await fetchProfile(id);
  } catch {
    return { title: 'Профиль временно недоступен' };
  }
  if (!profile) return { title: 'Продавец не найден' };
  return {
    title: `${profile.name} — отзывы и объявления`,
    description: `Профиль продавца ${profile.name}: рейтинг ${profile.rating.toFixed(1)} на основе ${profile.reviewsCount} отзывов.`,
    alternates: { canonical: `/users/${encodeURIComponent(id)}` },
  };
}

export default async function UserProfilePage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const [profile, reviews, listings, partsListings] = await Promise.all([
    fetchProfile(id),
    fetchReviews(id),
    fetchListings(id),
    fetchPartsListings(id),
  ]);
  if (!profile) notFound();

  const memberSince = new Intl.DateTimeFormat('ru-RU', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(profile.createdAt));

  const totalRatings = profile.ratingSummary.count;
  const hasMoreListings = listings.items.length >= LISTINGS_PREVIEW_LIMIT;
  const hasMoreParts = partsListings.items.length >= LISTINGS_PREVIEW_LIMIT;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-xs lg:flex-row">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start lg:flex-1">
          {profile.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatarUrl}
              alt={profile.name}
              width={96}
              height={96}
              className="h-24 w-24 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-neutral-100 text-3xl text-neutral-500">
              {profile.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-neutral-900">{profile.name}</h1>
              {profile.dealerType ? <DealerTypeBadge type={profile.dealerType} /> : null}
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <Stars value={profile.rating} size={20} />
              <span className="text-lg font-medium text-neutral-900">
                {profile.rating.toFixed(1)}
              </span>
              <span className="text-sm text-neutral-500">
                {profile.reviewsCount}{' '}
                {pluralize(profile.reviewsCount, 'отзыв', 'отзыва', 'отзывов')}
              </span>
            </div>
            <BadgeList badges={profile.badges} />
            <div className="text-sm text-neutral-500">
              {[profile.city, profile.region].filter(Boolean).join(', ')}
              {profile.region || profile.city ? ' · ' : ''}на сайте с {memberSince}
            </div>
          </div>
        </div>
        {totalRatings > 0 ? (
          <div className="flex flex-col gap-2 lg:w-72">
            <h2 className="text-sm font-semibold text-neutral-700">
              Распределение оценок
            </h2>
            <RatingDistribution
              distribution={profile.ratingSummary.distribution}
              total={totalRatings}
            />
          </div>
        ) : null}
      </header>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-xl font-semibold text-neutral-900">
            Объявления продавца
          </h2>
        </div>
        <SellerListingsTabs
          sellerId={profile.id}
          vehicles={listings.items}
          parts={partsListings.items}
          hasMoreVehicles={hasMoreListings}
          hasMoreParts={hasMoreParts}
        />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-xl font-semibold text-neutral-900">Отзывы</h2>
          {profile.reviewsCount > REVIEWS_PREVIEW_LIMIT ? (
            <Link
              href={`/users/${encodeURIComponent(profile.id)}/reviews`}
              className="text-sm font-medium text-brand-red-600 hover:text-brand-red-700"
            >
              Все отзывы ({profile.reviewsCount}) →
            </Link>
          ) : null}
        </div>
        <ReviewsListWithViewer
          reviews={reviews.items}
          targetUserId={profile.id}
          emptyText="О продавце пока нет отзывов."
        />
      </section>
    </main>
  );
}

function pluralize(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
