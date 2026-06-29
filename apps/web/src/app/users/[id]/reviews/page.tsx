import type {
  PaginationMeta,
  ReviewDto,
  SellerBadgeDto,
  RatingSummaryDto,
} from '@avto05/types';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { BadgeList } from '../../../../components/reviews/BadgeList';
import { RatingDistribution } from '../../../../components/reviews/RatingDistribution';
import { ReviewsListWithViewer } from '../../../../components/reviews/ReviewsListWithViewer';
import { Stars } from '../../../../components/reviews/Stars';
import { publicEnv } from '../../../../lib/env';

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
}

interface ReviewListResponse {
  items: ReviewDto[];
  page: PaginationMeta;
}

const PAGE_SIZE = 20;

const TYPE_FILTERS = ['ALL', 'BUYER_TO_SELLER', 'SELLER_TO_BUYER'] as const;
type TypeFilter = (typeof TYPE_FILTERS)[number];

const SORT_OPTIONS = ['DATE_DESC', 'DATE_ASC', 'RATING_DESC', 'RATING_ASC'] as const;
type SortOption = (typeof SORT_OPTIONS)[number];

function getServerApiBase(): string {
  const raw = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return raw.replace(/^(https?:\/\/)localhost(?=[:/])/i, '$1127.0.0.1');
}

async function fetchProfile(id: string): Promise<ProfileResponse | null> {
  const apiBase = getServerApiBase();
  const res = await fetch(`${apiBase}/users/${encodeURIComponent(id)}`, {
    next: { revalidate: 30 },
    headers: { 'x-client': 'web-ssr' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`profile fetch failed: ${res.status}`);
  return (await res.json()) as ProfileResponse;
}

async function fetchReviews(
  id: string,
  type: TypeFilter,
): Promise<ReviewListResponse> {
  const apiBase = getServerApiBase();
  const qs = new URLSearchParams();
  qs.set('limit', String(PAGE_SIZE));
  if (type !== 'ALL') qs.set('type', type);
  try {
    const res = await fetch(
      `${apiBase}/users/${encodeURIComponent(id)}/reviews?${qs}`,
      {
        next: { revalidate: 30 },
        headers: { 'x-client': 'web-ssr' },
      },
    );
    if (!res.ok) {
      return { items: [], page: { nextCursor: null, limit: PAGE_SIZE } };
    }
    return (await res.json()) as ReviewListResponse;
  } catch {
    return { items: [], page: { nextCursor: null, limit: PAGE_SIZE } };
  }
}

function parseType(raw: string | undefined): TypeFilter {
  if (raw === 'BUYER_TO_SELLER' || raw === 'SELLER_TO_BUYER') return raw;
  return 'ALL';
}

function parseSort(raw: string | undefined): SortOption {
  if (raw && (SORT_OPTIONS as readonly string[]).includes(raw)) return raw as SortOption;
  return 'DATE_DESC';
}

function applySort(items: ReviewDto[], sort: SortOption): ReviewDto[] {
  const arr = [...items];
  switch (sort) {
    case 'DATE_ASC':
      return arr.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    case 'RATING_DESC':
      return arr.sort((a, b) => b.rating - a.rating);
    case 'RATING_ASC':
      return arr.sort((a, b) => a.rating - b.rating);
    case 'DATE_DESC':
    default:
      return arr;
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
    return { title: 'Отзывы временно недоступны — Avto05.ru' };
  }
  if (!profile) return { title: 'Продавец не найден — Avto05.ru' };
  return {
    title: `Отзывы о ${profile.name} — Avto05.ru`,
    description: `Все отзывы о продавце ${profile.name}: рейтинг ${profile.rating.toFixed(1)} на основе ${profile.reviewsCount} отзывов.`,
  };
}

export default async function UserReviewsPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const typeRaw = typeof sp.type === 'string' ? sp.type : undefined;
  const sortRaw = typeof sp.sort === 'string' ? sp.sort : undefined;
  const type = parseType(typeRaw);
  const sort = parseSort(sortRaw);

  const [profile, reviews] = await Promise.all([
    fetchProfile(id),
    fetchReviews(id, type),
  ]);
  if (!profile) notFound();

  const sortedItems = applySort(reviews.items, sort);
  const totalRatings = profile.ratingSummary.count;

  function buildHref(next: { type?: TypeFilter; sort?: SortOption }): string {
    const qs = new URLSearchParams();
    const t = next.type ?? type;
    const s = next.sort ?? sort;
    if (t !== 'ALL') qs.set('type', t);
    if (s !== 'DATE_DESC') qs.set('sort', s);
    const tail = qs.size > 0 ? `?${qs}` : '';
    return `/users/${encodeURIComponent(id)}/reviews${tail}`;
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
      <nav className="text-sm text-neutral-500">
        <Link
          href={`/users/${encodeURIComponent(profile.id)}`}
          className="hover:text-brand-red-600"
        >
          ← К профилю продавца
        </Link>
      </nav>

      <header className="flex flex-col gap-6 rounded-xl border border-neutral-200 bg-white p-6 shadow-xs lg:flex-row">
        <div className="flex flex-1 flex-col gap-3">
          <h1 className="text-2xl font-semibold text-neutral-900">
            Отзывы о {profile.name}
          </h1>
          <div className="flex flex-wrap items-baseline gap-3">
            <Stars value={profile.rating} size={20} />
            <span className="text-lg font-medium text-neutral-900">
              {profile.rating.toFixed(1)}
            </span>
            <span className="text-sm text-neutral-500">
              {profile.reviewsCount} отзывов
            </span>
          </div>
          <BadgeList badges={profile.badges} />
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

      <section className="sticky top-0 z-10 -mx-4 flex flex-col gap-3 border-b border-neutral-200 bg-neutral-50 px-4 py-3 sm:rounded-md sm:border sm:bg-white sm:py-4">
        <FilterRow
          label="Тип"
          options={[
            { value: 'ALL', label: 'Все' },
            { value: 'BUYER_TO_SELLER', label: 'Покупатели' },
            { value: 'SELLER_TO_BUYER', label: 'Продавцы' },
          ]}
          current={type}
          buildHref={(v) => buildHref({ type: v as TypeFilter })}
        />
        <FilterRow
          label="Сортировка"
          options={[
            { value: 'DATE_DESC', label: 'Новые' },
            { value: 'DATE_ASC', label: 'Старые' },
            { value: 'RATING_ASC', label: 'Низкий рейтинг' },
            { value: 'RATING_DESC', label: 'Высокий рейтинг' },
          ]}
          current={sort}
          buildHref={(v) => buildHref({ sort: v as SortOption })}
        />
      </section>

      <section>
        <ReviewsListWithViewer
          reviews={sortedItems}
          targetUserId={profile.id}
          emptyText="По выбранным фильтрам отзывов нет."
        />
      </section>
    </main>
  );
}

function FilterRow({
  label,
  options,
  current,
  buildHref,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  current: string;
  buildHref: (v: string) => string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
        {label}
      </span>
      {options.map((opt) => {
        const active = opt.value === current;
        return (
          <Link
            key={opt.value}
            href={buildHref(opt.value)}
            scroll={false}
            className={
              active
                ? 'rounded-full bg-brand-red-500 px-3 py-1 text-xs font-medium text-white'
                : 'rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50'
            }
          >
            {opt.label}
          </Link>
        );
      })}
    </div>
  );
}
