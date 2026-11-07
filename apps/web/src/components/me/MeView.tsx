'use client';

import type { ListingListItem, UserDto } from '@avto05/types';
import { Button } from '@avto05/ui';
import {
  Car,
  CheckCircle2,
  ChevronRight,
  FileText,
  Heart,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import { authApi, meApi, verificationApi } from '@/lib/api/auth';
import { apiFetch, ApiError } from '@/lib/api/client';
import { listingsApi } from '@/lib/api/listings';
import { publicEnv } from '@/lib/env';

interface ModerationStats {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
}

const STAFF_ROLES: ReadonlyArray<string> = ['MODERATOR', 'ADMIN', 'SUPERADMIN'];
const ADMIN_ROLES: ReadonlyArray<string> = ['ADMIN', 'SUPERADMIN'];
const MODERATION_STATUSES = new Set(['SUBMITTED', 'NEEDS_HUMAN', 'AUTO_APPROVED']);
const DRAFT_STATUSES = new Set(['DRAFT', 'NEEDS_EDIT']);
const REJECTED_STATUSES = new Set(['REJECTED']);

const ADMIN_URL = publicEnv.NEXT_PUBLIC_ADMIN_URL.replace(/\/$/, '');

const STATUS_CLASS: Record<string, string> = {
  PUBLISHED: 'bg-success-100 text-success-800',
  SUBMITTED: 'bg-info-100 text-info-800',
  NEEDS_HUMAN: 'bg-warning-100 text-warning-800',
  AUTO_APPROVED: 'bg-info-100 text-info-800',
  DRAFT: 'bg-neutral-100 text-neutral-700',
  NEEDS_EDIT: 'bg-warning-100 text-warning-800',
  REJECTED: 'bg-danger-100 text-danger-800',
  ARCHIVED: 'bg-neutral-100 text-neutral-600',
  SOLD: 'bg-neutral-100 text-neutral-600',
  EXPIRED: 'bg-neutral-100 text-neutral-600',
};

function formatPrice(raw: string | number, currency: string): string {
  const value = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(value)) return String(raw);
  return `${new Intl.NumberFormat('ru-RU').format(Math.round(value))} ${currency === 'RUB' ? '₽' : currency}`;
}

export function MeView() {
  const t = useTranslations('me');
  const tStatus = useTranslations('myListings.status');
  const router = useRouter();
  const [user, setUser] = useState<UserDto | null>(null);
  const [listings, setListings] = useState<ListingListItem[]>([]);
  const [stats, setStats] = useState<ModerationStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [phoneVerified, setPhoneVerified] = useState<boolean | null>(null);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      meApi.get(),
      listingsApi
        .mine({ limit: 50 })
        .catch(() => ({ items: [], page: { nextCursor: null, limit: 50 } })),
    ])
      .then(([currentUser, page]) => {
        if (cancelled) return;
        setUser(currentUser);
        setListings(page.items);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace('/login?next=/me');
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    verificationApi
      .status()
      .then((value) => {
        if (!cancelled) setPhoneVerified(value.verified);
      })
      .catch(() => {
        if (!cancelled) setPhoneVerified(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !STAFF_ROLES.includes(user.role)) return;
    let cancelled = false;
    apiFetch<ModerationStats>('/admin/moderation/stats')
      .then((value) => {
        if (!cancelled) setStats(value);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [user]);

  const counts = useMemo(() => {
    let published = 0;
    let moderation = 0;
    let drafts = 0;
    let rejected = 0;
    for (const item of listings) {
      if (item.status === 'PUBLISHED') published += 1;
      else if (MODERATION_STATUSES.has(item.status)) moderation += 1;
      else if (DRAFT_STATUSES.has(item.status)) drafts += 1;
      else if (REJECTED_STATUSES.has(item.status)) rejected += 1;
    }
    return { total: listings.length, published, moderation, drafts, rejected };
  }, [listings]);

  async function resendVerification(): Promise<void> {
    if (resendState === 'sending') return;
    setResendState('sending');
    try {
      await authApi.resendMyEmail();
      setResendState('sent');
    } catch {
      setResendState('error');
    }
  }

  async function handleLogout(): Promise<void> {
    try {
      await authApi.logout();
    } catch {
      /* ignore */
    }
    router.replace('/login');
    router.refresh();
  }

  if (loading) {
    return <div className="container-content py-12 text-neutral-500">{t('loading')}</div>;
  }
  if (!user) return null;

  const isStaff = STAFF_ROLES.includes(user.role);
  const isAdmin = ADMIN_ROLES.includes(user.role);
  const initials = user.name.trim().slice(0, 1).toUpperCase() || 'A';
  const recent = listings.slice(0, 3);

  const statCards = [
    { key: 'total', label: t('dashboard.total'), value: counts.total, href: '/me/listings' },
    {
      key: 'published',
      label: t('dashboard.published'),
      value: counts.published,
      href: '/me/listings',
    },
    {
      key: 'moderation',
      label: t('dashboard.moderation'),
      value: counts.moderation,
      href: '/me/listings',
    },
    { key: 'drafts', label: t('dashboard.drafts'), value: counts.drafts, href: '/me/listings' },
  ] as const;

  const actions: Array<{
    href: string;
    label: string;
    Icon: typeof Plus;
    primary?: boolean;
  }> = [
    { href: '/listing/new', label: t('actions.newListing'), Icon: Plus, primary: true },
    { href: '/me/listings', label: t('actions.myListings'), Icon: Car },
    { href: '/favorites', label: t('actions.favorites'), Icon: Heart },
    { href: '/messages', label: t('actions.messages'), Icon: MessageCircle },
    { href: '/me/bonuses', label: t('actions.bonuses'), Icon: Sparkles },
    ...(phoneVerified === true
      ? []
      : [{ href: '/verify-phone', label: t('actions.verifyPhone'), Icon: Phone }]),
    { href: '/me/settings', label: t('actions.settings'), Icon: Settings },
  ];

  return (
    <div className="container-content flex flex-col gap-5 py-6 sm:py-8">
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-theme-blue-100 text-xl font-bold text-theme-blue-700">
              {initials}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold text-neutral-900">{user.name}</h1>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-neutral-500">
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {user.email}
              </p>
              <p className="mt-1 text-xs text-neutral-400">
                {t('stats.memberSince', {
                  date: new Date(user.createdAt).toLocaleDateString('ru-RU'),
                })}
              </p>
            </div>
          </div>
          <Button asChild variant="primary" className="shrink-0 gap-2">
            <Link href="/listing/new">
              <Plus className="h-4 w-4" aria-hidden />
              {t('actions.newListing')}
            </Link>
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
              user.emailVerifiedAt
                ? 'bg-success-50 text-success-700'
                : 'bg-danger-50 text-danger-700'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            {user.emailVerifiedAt ? t('dashboard.emailVerified') : t('dashboard.emailUnverified')}
          </span>
          {phoneVerified === true ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2.5 py-1 font-medium text-success-700">
              <Phone className="h-3.5 w-3.5" aria-hidden />
              {t('dashboard.phoneVerified')}
            </span>
          ) : (
            <Link
              href="/verify-phone"
              className="inline-flex items-center gap-1 rounded-full bg-theme-blue-50 px-2.5 py-1 font-medium text-theme-blue-700 hover:bg-theme-blue-100"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden />
              {t('actions.verifyPhone')}
            </Link>
          )}
        </div>
      </section>

      {!user.emailVerifiedAt ? (
        <div className="flex flex-col gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900 sm:flex-row sm:items-center sm:justify-between">
          <span>{t('dashboard.emailBanner')}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={resendState === 'sending' || resendState === 'sent'}
            onClick={() => void resendVerification()}
            className="shrink-0"
          >
            {resendState === 'sent'
              ? t('dashboard.emailResent')
              : resendState === 'sending'
                ? t('dashboard.emailSending')
                : t('dashboard.resendEmail')}
          </Button>
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {statCards.map((card) => (
          <Link
            key={card.key}
            href={card.href}
            className="flex flex-col gap-1 rounded-xl border border-neutral-200 bg-white p-4 transition-colors hover:border-theme-blue-300 hover:bg-theme-blue-50/30"
          >
            <span className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              {card.label}
            </span>
            <span className="text-2xl font-bold tabular-nums text-neutral-900">{card.value}</span>
          </Link>
        ))}
      </section>

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {actions.map(({ href, label, Icon, primary }) => (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition-colors ${
              primary
                ? 'border-theme-blue-700 bg-theme-blue-700 text-white hover:bg-theme-blue-800'
                : 'border-neutral-200 bg-white text-neutral-800 hover:border-theme-blue-300 hover:bg-theme-blue-50/30'
            }`}
          >
            <Icon
              className={`h-5 w-5 shrink-0 ${primary ? 'text-white' : 'text-theme-blue-600'}`}
              aria-hidden
            />
            <span className="min-w-0">{label}</span>
          </Link>
        ))}
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3">
          <h2 className="text-base font-semibold text-neutral-900">{t('dashboard.recent')}</h2>
          <Link
            href="/me/listings"
            className="inline-flex items-center gap-1 text-sm font-medium text-theme-blue-700 hover:underline"
          >
            {t('dashboard.all')}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <FileText className="h-8 w-8 text-neutral-300" aria-hidden />
            <p className="text-sm text-neutral-500">{t('dashboard.noListings')}</p>
            <Link
              href="/listing/new"
              className="text-sm font-medium text-theme-blue-700 hover:underline"
            >
              {t('actions.newListing')}
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {recent.map((item) => {
              const href = DRAFT_STATUSES.has(item.status)
                ? `/listing/${item.shortId}/edit`
                : `/listing/${item.shortId}`;
              const cover = item.cover?.thumbUrl ?? item.cover?.url ?? null;
              return (
                <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                  <Link
                    href={href}
                    className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md bg-neutral-100"
                  >
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={href}
                      className="truncate text-sm font-semibold text-neutral-900 hover:text-theme-blue-700"
                    >
                      {item.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                      <span
                        className={`rounded-sm px-1.5 py-0.5 font-medium ${STATUS_CLASS[item.status] ?? 'bg-neutral-100 text-neutral-600'}`}
                      >
                        {tStatus(item.status)}
                      </span>
                      <span className="tabular-nums">{formatPrice(item.price, item.currency)}</span>
                      <span className="truncate">{item.cityName}</span>
                    </div>
                  </div>
                  <Link
                    href={href}
                    className="shrink-0 text-theme-blue-700"
                    aria-label={t('dashboard.open')}
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {isStaff ? (
        <section className="rounded-xl border border-brand-red-200 bg-brand-red-50 p-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-brand-red-700">
            <ShieldCheck className="h-5 w-5" aria-hidden />
            {isAdmin ? t('staff.adminTitle') : t('staff.moderatorTitle')}
          </h2>
          <p className="mt-1 text-sm text-brand-red-700">{t('staff.subtitle')}</p>
          <p className="mt-3 text-sm font-medium text-neutral-900">
            {stats
              ? stats.pending > 0
                ? t('staff.pending', { count: stats.pending })
                : t('staff.pendingEmpty')
              : t('staff.pendingUnknown')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="primary" size="sm">
              <a href={`${ADMIN_URL}/moderation`}>{t('staff.openQueue')}</a>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a href={`${ADMIN_URL}/listings`}>{t('staff.openListings')}</a>
            </Button>
            {isAdmin ? (
              <Button asChild variant="ghost" size="sm">
                <a href={`${ADMIN_URL}/config`}>{t('staff.openConfig')}</a>
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="flex justify-end">
        <Button variant="ghost" onClick={handleLogout}>
          {t('logout')}
        </Button>
      </div>
    </div>
  );
}
