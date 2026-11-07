'use client';

import type { ListingListItem } from '@avto05/types';
import { Button } from '@avto05/ui';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { SmartPhoto } from '@/components/listing/SmartPhoto';
import { ApiError } from '@/lib/api/client';
import { listingsApi } from '@/lib/api/listings';
import {
  consumePromoApplyResult,
  type PromoApplyResult,
  type PromoCreditType,
} from '@/lib/promo-result';

type TabKey = 'ALL' | 'PUBLISHED' | 'SUBMITTED' | 'DRAFT' | 'REJECTED' | 'ARCHIVED';

const TABS: ReadonlyArray<TabKey> = [
  'ALL',
  'PUBLISHED',
  'SUBMITTED',
  'DRAFT',
  'REJECTED',
  'ARCHIVED',
];

// NEEDS_HUMAN — тоже «на проверке»: антифрод, но человек ещё не смотрел.
const TAB_STATUSES: Record<Exclude<TabKey, 'ALL'>, ReadonlyArray<string>> = {
  PUBLISHED: ['PUBLISHED'],
  SUBMITTED: ['SUBMITTED', 'NEEDS_HUMAN'],
  DRAFT: ['DRAFT'],
  REJECTED: ['REJECTED'],
  ARCHIVED: ['ARCHIVED', 'SOLD', 'EXPIRED', 'NEEDS_EDIT'],
};

const STATUS_CLASS: Record<string, string> = {
  PUBLISHED: 'bg-success-100 text-success-800',
  SUBMITTED: 'bg-info-100 text-info-800',
  NEEDS_HUMAN: 'bg-warning-100 text-warning-800',
  DRAFT: 'bg-neutral-100 text-neutral-600',
  REJECTED: 'bg-danger-100 text-danger-800',
  ARCHIVED: 'bg-neutral-100 text-neutral-600',
};

function formatPrice(raw: string | number, currency: string): string {
  const num = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(num)) return String(raw);
  return `${new Intl.NumberFormat('ru-RU').format(Math.round(num))} ${currency === 'RUB' ? '₽' : currency}`;
}

export function MyListingsView() {
  const t = useTranslations('myListings');
  const tPromo = useTranslations('home.card');
  const router = useRouter();
  const [items, setItems] = useState<ListingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [phoneRequired, setPhoneRequired] = useState(false);
  const [emailRequired, setEmailRequired] = useState(false);
  const [tab, setTab] = useState<TabKey>('ALL');
  // Итог применения бонусов передаёт CreateListingForm через sessionStorage:
  // после навигации показываем, что списалось, а что нет.
  const [promoResult, setPromoResult] = useState<PromoApplyResult | null>(null);

  const load = useCallback(async () => {
    try {
      const page = await listingsApi.mine({ limit: 50 });
      setItems(page.items);
      setFailed(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace('/login?next=/me/listings');
        return;
      }
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPromoResult(consumePromoApplyResult());
  }, []);

  const counts = useMemo(() => {
    const byTab: Record<TabKey, number> = {
      ALL: items.length,
      PUBLISHED: 0,
      SUBMITTED: 0,
      DRAFT: 0,
      REJECTED: 0,
      ARCHIVED: 0,
    };
    for (const item of items) {
      for (const key of TABS) {
        if (key === 'ALL') continue;
        if (TAB_STATUSES[key].includes(item.status)) byTab[key] += 1;
      }
    }
    return byTab;
  }, [items]);

  const visible = useMemo(
    () => (tab === 'ALL' ? items : items.filter((item) => TAB_STATUSES[tab].includes(item.status))),
    [items, tab],
  );

  const promoCreditLabel = (type: PromoCreditType): string =>
    type === 'TOP' ? tPromo('promo.top') : tPromo('promo.urgent');

  async function runAction(id: string, action: 'submit' | 'archive' | 'sold' | 'delete') {
    setBusyId(id);
    setActionError(null);
    setPhoneRequired(false);
    setEmailRequired(false);
    try {
      if (action === 'submit') await listingsApi.submit(id);
      if (action === 'archive') await listingsApi.archive(id);
      if (action === 'sold') await listingsApi.markSold(id);
      if (action === 'delete') await listingsApi.remove(id);
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'phone_not_verified') {
        setPhoneRequired(true);
      } else if (err instanceof ApiError && err.code === 'email_not_verified') {
        setEmailRequired(true);
      } else if (err instanceof ApiError) {
        const firstFieldError = err.problem.errors?.[0]?.message;
        setActionError(firstFieldError ?? err.problem.detail ?? err.problem.title);
      } else {
        setActionError(t('actionError'));
      }
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <div className="container-content py-12 text-neutral-500">{t('loading')}</div>;
  }

  if (failed) {
    return <div className="container-content py-12 text-danger">{t('error')}</div>;
  }

  return (
    <div className="container-content py-8 lg:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">{t('title')}</h1>
          <p className="mt-1 text-sm text-neutral-600">{t('subtitle')}</p>
        </div>
        <Button asChild variant="primary">
          <Link href="/listing/new">
            <Plus className="mr-2 h-4 w-4" aria-hidden />
            {t('newListing')}
          </Link>
        </Button>
      </header>

      {promoResult ? (
        <div
          role="status"
          className="mt-4 flex flex-col gap-1 rounded-md border border-theme-blue-200 bg-theme-blue-50/60 px-4 py-3 text-sm text-neutral-700"
        >
          {promoResult.skipped ? <p>{t('promoResult.skipped')}</p> : null}
          {promoResult.applied.length > 0 ? (
            <p className="font-medium text-success-800">
              {t('promoResult.applied', {
                types: promoResult.applied.map(promoCreditLabel).join(', '),
              })}
            </p>
          ) : null}
          {promoResult.failed.length > 0 ? (
            <p className="font-medium text-danger">
              {t('promoResult.failed', {
                types: promoResult.failed.map(promoCreditLabel).join(', '),
              })}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => setPromoResult(null)}
            className="self-start text-xs font-medium text-theme-blue-700 hover:underline"
          >
            {t('promoResult.dismiss')}
          </button>
        </div>
      ) : null}

      {phoneRequired ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900">
          <span>{t('phoneRequired')}</span>
          <Link href="/verify-phone" className="font-medium underline">
            {t('verifyPhone')}
          </Link>
        </div>
      ) : null}

      {emailRequired ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900">
          <span>{t('emailRequired')}</span>
          <Link href="/me" className="font-medium underline">
            {t('goToCabinet')}
          </Link>
        </div>
      ) : null}

      {actionError ? (
        <p role="alert" className="mt-4 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">
          {actionError}
        </p>
      ) : null}

      <nav className="mt-6 flex flex-wrap gap-2" aria-label={t('title')}>
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={
              tab === key
                ? 'rounded-md bg-brand-red-500 px-3 py-1.5 text-sm font-medium text-white'
                : 'rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100'
            }
          >
            {t(`tabs.${key}`)} <span className="tabular-nums opacity-70">{counts[key]}</span>
          </button>
        ))}
      </nav>

      {visible.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-neutral-200 bg-white p-10 text-center">
          <p className="text-neutral-600">{t('empty')}</p>
          <Button asChild variant="primary" className="mt-4">
            <Link href="/listing/new">{t('newListing')}</Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => {
            const busy = busyId === item.id;
            const cover = item.cover?.thumbUrl ?? item.cover?.url ?? null;
            return (
              <li
                key={item.id}
                className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white"
              >
                <Link
                  href={`/listing/${item.shortId}`}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100"
                >
                  {cover ? (
                    <SmartPhoto
                      src={cover}
                      alt={item.title}
                      sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                      className="absolute inset-0"
                    />
                  ) : null}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-sm px-2 py-0.5 text-xs font-medium ${
                        STATUS_CLASS[item.status] ?? 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      {t(`status.${item.status}`)}
                    </span>
                    <span className="text-xs text-neutral-500">{item.cityName}</span>
                  </div>
                  <Link
                    href={`/listing/${item.shortId}`}
                    className="truncate text-base font-semibold text-neutral-900 hover:text-brand-red-600"
                  >
                    {item.title}
                  </Link>
                  <div className="text-sm font-semibold tabular-nums text-neutral-900">
                    {formatPrice(item.price, item.currency)}
                  </div>
                  {item.publishedAt ? (
                    <div className="text-xs text-neutral-500">
                      {t('publishedAt', {
                        date: new Date(item.publishedAt).toLocaleDateString('ru-RU'),
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2 px-3 pb-3">
                  {item.status === 'DRAFT' || item.status === 'NEEDS_EDIT' ? (
                    <>
                      <Button asChild size="sm" variant="primary">
                        <Link href={`/listing/${item.shortId}/edit`}>{t('edit')}</Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void runAction(item.id, 'submit')}
                      >
                        {t('publish')}
                      </Button>
                    </>
                  ) : null}
                  {item.status === 'PUBLISHED' ? (
                    <>
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/listing/${item.shortId}`}>{t('open')}</Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void runAction(item.id, 'sold')}
                      >
                        {t('markSold')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void runAction(item.id, 'archive')}
                      >
                        {t('archive')}
                      </Button>
                    </>
                  ) : null}
                  {(item.status === 'SUBMITTED' ||
                    item.status === 'NEEDS_HUMAN' ||
                    item.status === 'ARCHIVED') && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void runAction(item.id, 'archive')}
                    >
                      {t('archive')}
                    </Button>
                  )}
                  {item.status !== 'PUBLISHED' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(t('confirmDelete'))) void runAction(item.id, 'delete');
                      }}
                    >
                      {t('delete')}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
