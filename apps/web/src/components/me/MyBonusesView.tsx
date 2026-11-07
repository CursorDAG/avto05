'use client';

import type { ListingListItem, PromotionType } from '@avto05/types';
import { Flame, Star } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { apiFetch, ApiError } from '@/lib/api/client';
import { listingsApi } from '@/lib/api/listings';
import { getActivePromotionBadges } from '@/lib/promotions';

interface CreditsResponse {
  balances: { TOP: number; URGENT: number };
  items: Array<{ id: string; type: string; quantity: number; source: string; createdAt: string }>;
}

export function MyBonusesView() {
  const router = useRouter();
  const tPromo = useTranslations('home.card');
  const [credits, setCredits] = useState<CreditsResponse | null>(null);
  const [listings, setListings] = useState<ListingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const [creditsRes, listingsRes] = await Promise.all([
      apiFetch<CreditsResponse>('/billing/credits'),
      listingsApi.mine({ limit: 50 }),
    ]);
    setCredits(creditsRes);
    setListings(listingsRes.items.filter((item) => item.status === 'PUBLISHED'));
  }

  useEffect(() => {
    let cancelled = false;
    load()
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace('/login?next=/me/bonuses');
          return;
        }
        setError('Не удалось загрузить бонусы.');
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [router]);

  function promoLabel(type: PromotionType): string {
    if (type === 'TOP') return tPromo('promo.top');
    if (type === 'URGENT') return tPromo('promo.urgent');
    return type;
  }

  async function apply(listingId: string, type: 'TOP' | 'URGENT'): Promise<void> {
    if (applying) return;
    setApplying(`${listingId}-${type}`);
    setError('');
    try {
      const updated = await listingsApi.applyCredit(listingId, type);
      // Продвижения независимы: сервер возвращает полный актуальный набор,
      // поэтому заменяем его целиком, а не одно поле.
      setListings((prev) =>
        prev.map((item) =>
          item.id === listingId ? { ...item, promotions: updated.promotions } : item,
        ),
      );
      setCredits((prev) =>
        prev
          ? {
              ...prev,
              balances: {
                ...prev.balances,
                [type]: Math.max(0, prev.balances[type] - 1),
              },
            }
          : prev,
      );
    } catch (err) {
      const message =
        err instanceof ApiError && err.status === 409
          ? 'Бонус закончился или объявление уже нельзя продвинуть.'
          : 'Не удалось применить бонус.';
      setError(message);
      await load().catch(() => null);
    } finally {
      setApplying(null);
    }
  }

  if (loading) {
    return <div className="container-content py-12 text-neutral-500">Загружаем бонусы…</div>;
  }

  return (
    <div className="container-content flex flex-col gap-5 py-6 sm:py-8">
      <nav aria-label="breadcrumb" className="text-sm text-neutral-500">
        <Link href="/me" className="hover:text-neutral-900">
          Кабинет
        </Link>
        <span className="mx-1.5 text-neutral-300">›</span>
        <span className="text-neutral-900">Бонусы</span>
      </nav>

      <header>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-900">Бонусы продвижения</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Бесплатные размещения «Срочно» и «ТОП». Выберите объявление и примените бонус — деньги не
          списываются.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-neutral-700">
            <Flame className="h-5 w-5 text-danger-600" aria-hidden />
            Срочно
          </div>
          <span className="text-2xl font-bold tabular-nums text-neutral-900">
            {credits?.balances.URGENT ?? 0}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-neutral-700">
            <Star className="h-5 w-5 text-warning-600" aria-hidden />
            ТОП
          </div>
          <span className="text-2xl font-bold tabular-nums text-neutral-900">
            {credits?.balances.TOP ?? 0}
          </span>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">{error}</p>
      ) : null}

      {listings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
          Нет опубликованных объявлений, к которым можно применить бонус.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {listings.map((item) => {
            const active = getActivePromotionBadges(item.promotions).active;
            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-neutral-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {item.cityName}
                    {active.length > 0
                      ? ` · ${tPromo('promo.activeNow', {
                          types: active.map((promotion) => promoLabel(promotion.type)).join(', '),
                        })}`
                      : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={!credits?.balances.URGENT || Boolean(applying)}
                    onClick={() => apply(item.id, 'URGENT')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-danger-200 px-3 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Flame className="h-4 w-4" aria-hidden />
                    Срочно
                  </button>
                  <button
                    type="button"
                    disabled={!credits?.balances.TOP || Boolean(applying)}
                    onClick={() => apply(item.id, 'TOP')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-warning-200 px-3 text-sm font-medium text-warning-800 transition-colors hover:bg-warning-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Star className="h-4 w-4" aria-hidden />
                    ТОП
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
