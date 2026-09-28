import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { publicEnv } from '@/lib/env';

interface SellerProfileShape {
  id: string;
  name: string;
  avatarUrl: string | null;
  rating: number;
  reviewsCount: number;
  createdAt: string | null;
}

async function fetchSellerProfile(authorId: string): Promise<SellerProfileShape | null> {
  const apiBase = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '').replace(
    /^(https?:\/\/)localhost(?=[:/])/i,
    '$1127.0.0.1',
  );
  try {
    const res = await fetch(`${apiBase}/users/${encodeURIComponent(authorId)}`, {
      headers: { 'x-client': 'web-ssr' },
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<SellerProfileShape> & { id?: string; name?: string };
    if (!json.id || !json.name) return null;
    return {
      id: json.id,
      name: json.name,
      avatarUrl: json.avatarUrl ?? null,
      rating: typeof json.rating === 'number' ? json.rating : 0,
      reviewsCount: typeof json.reviewsCount === 'number' ? json.reviewsCount : 0,
      createdAt: json.createdAt ?? null,
    };
  } catch {
    return null;
  }
}

interface SellerCardProps {
  authorId: string;
}

export async function SellerCard({ authorId }: SellerCardProps) {
  const profile = await fetchSellerProfile(authorId);
  return <SellerCardView profile={profile} authorId={authorId} />;
}

interface SellerCardViewProps {
  profile: SellerProfileShape | null;
  authorId: string;
}

function SellerCardView({ profile, authorId }: SellerCardViewProps) {
  const t = useTranslations('listing.detail.seller');
  const name = profile?.name ?? '—';
  const initial = name.charAt(0).toUpperCase();
  const memberSince = profile?.createdAt
    ? new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(
        new Date(profile.createdAt),
      )
    : null;
  const rating = profile?.rating ?? 0;
  const reviewsCount = profile?.reviewsCount ?? 0;

  return (
    <section
      aria-labelledby="seller-title"
      className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm"
    >
      <h2 id="seller-title" className="sr-only">
        {t('title')}
      </h2>
      <div className="flex items-start gap-3">
        {profile?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.avatarUrl}
            alt={name}
            width={56}
            height={56}
            className="h-12 w-12 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-2xl font-semibold text-neutral-500">
            {initial}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-neutral-900">{name}</p>
          {reviewsCount > 0 ? (
            <p className="mt-0.5 text-sm text-neutral-600">
              <span className="font-medium text-warning-700">{rating.toFixed(1)}</span>
              <span className="text-neutral-400"> · </span>
              <span>{pluralizeReviews(reviewsCount)}</span>
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-neutral-500">{t('noReviews')}</p>
          )}
          {memberSince ? (
            <p className="mt-0.5 text-xs text-neutral-500">
              {t('memberSince', { date: memberSince })}
            </p>
          ) : null}
        </div>
      </div>
      <Link
        href={`/users/${encodeURIComponent(authorId)}`}
        className="mt-4 inline-flex w-full items-center justify-center rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-700 transition hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
      >
        {t('viewProfile')}
      </Link>
    </section>
  );
}

function pluralizeReviews(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} отзыв`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} отзыва`;
  return `${n} отзывов`;
}
