'use client';

import { AlertTriangle, Copy, Loader2, MessageCircle, Phone, Share2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { HeartIcon } from '@/components/favorites/HeartIcon';
import { ApiError } from '@/lib/api/client';
import { conversationsApi } from '@/lib/api/conversations';
import { listingsApi, type ContactRevealResult } from '@/lib/api/listings';
import { getAccessToken } from '@/lib/api/token-store';
import { getFavorites, subscribeFavorites, toggleFavorite } from '@/lib/favorites';

interface PriceCardProps {
  /** id объявления (cuid) — нужен, чтобы открыть диалог с продавцом. */
  listingId: string;
  listingShortId: string;
  price: string;
  currency: string;
  isNegotiable: boolean;
  isExchange: boolean;
  customsCleared: boolean;
  shareUrl: string;
  shareTitle: string;
  /** [contract-change 2026-12-03] Телефон в объявлении необязателен. */
  hasContactPhone: boolean;
  contactPhoneVerified: boolean;
}

function formatPrice(raw: string | number, currency: string): string {
  const num = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(num)) return String(raw);
  const n = Math.round(num);
  const formatted = new Intl.NumberFormat('ru-RU').format(n);
  const sym = currency === 'RUB' ? '₽' : currency;
  return `${formatted} ${sym}`;
}

export function PriceCard({
  listingId,
  listingShortId,
  price,
  currency,
  isNegotiable,
  isExchange,
  customsCleared,
  shareUrl,
  shareTitle,
  hasContactPhone,
  contactPhoneVerified,
}: PriceCardProps) {
  const t = useTranslations('listing.detail.price');
  const router = useRouter();
  const [phone, setPhone] = useState<ContactRevealResult | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [phoneCopied, setPhoneCopied] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(false);
  const [shareToast, setShareToast] = useState(false);

  useEffect(() => {
    const sync = () => setFavorite(getFavorites().includes(listingShortId));
    sync();
    return subscribeFavorites(sync);
  }, [listingShortId]);

  async function onShare(): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        await (navigator as Navigator & { share: (data: ShareData) => Promise<void> }).share({
          title: shareTitle,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // ignore — fallback to copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareToast(true);
      setTimeout(() => setShareToast(false), 2000);
    } catch {
      // ignore
    }
  }

  async function onReveal(): Promise<void> {
    if (revealing) return;
    setRevealing(true);
    setRevealError(null);
    try {
      const result = await listingsApi.revealContact(listingShortId);
      setPhone(result);
    } catch (err) {
      // Номера нет вовсе (contact_phone_missing) — это не ошибка сети:
      // карточка просто уходит в сценарий «пишите в чат».
      if (err instanceof ApiError && err.code === 'contact_phone_missing') {
        setRevealError(t('noPhone'));
      } else {
        setRevealError(t('revealError'));
      }
    } finally {
      setRevealing(false);
    }
  }

  async function onCopyPhone(): Promise<void> {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone.phone);
      setPhoneCopied(true);
      setTimeout(() => setPhoneCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  // «Написать продавцу» — основной канал контакта, если номера нет, и
  // единственный, через который продавец может передать номер сам.
  async function onMessage(): Promise<void> {
    if (chatLoading) return;
    setChatError(null);
    if (!getAccessToken()) {
      router.push(`/login?next=${encodeURIComponent(`/listing/${listingShortId}`)}`);
      return;
    }
    setChatLoading(true);
    try {
      const conversation = await conversationsApi.start(listingId);
      router.push(`/messages/${conversation.conversationId}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_not_verified') {
        setChatError(t('chatEmailNotVerified'));
      } else if (err instanceof ApiError && err.code === 'self_conversation') {
        setChatError(t('chatOwnListing'));
      } else {
        setChatError(t('chatError'));
      }
    } finally {
      setChatLoading(false);
    }
  }

  const showUnverifiedWarning = hasContactPhone && !contactPhoneVerified;
  const messageButtonClass = hasContactPhone
    ? 'inline-flex items-center justify-center gap-2 rounded-md border border-neutral-300 bg-white px-4 py-3 text-sm font-semibold text-neutral-800 transition hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2'
    : 'btn-shine inline-flex items-center justify-center gap-2 rounded-md bg-brand-red-500 px-4 py-3 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-red-600 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2';

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
      <p className="text-3xl font-bold text-neutral-900 tnum">{formatPrice(price, currency)}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {isNegotiable ? (
          <span className="inline-flex items-center rounded-full bg-warning-50 px-3 py-1 text-xs font-medium text-warning-700">
            {t('negotiable')}
          </span>
        ) : null}
        {isExchange ? (
          <span className="inline-flex items-center rounded-full bg-info-50 px-3 py-1 text-xs font-medium text-info-700">
            {t('exchange')}
          </span>
        ) : null}
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${
            customsCleared ? 'bg-success-50 text-success-700' : 'bg-danger-50 text-danger-700'
          }`}
        >
          {customsCleared ? t('customs') : t('notCustoms')}
        </span>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        {hasContactPhone ? (
          phone ? (
            <div className="flex flex-col gap-2 rounded-md bg-neutral-50 px-4 py-3">
              <a
                href={`tel:${phone.phone}`}
                className="flex items-center justify-center gap-2 text-2xl font-semibold text-neutral-900 tnum hover:text-brand-red-600"
                title={t('callTitle')}
              >
                <Phone className="h-5 w-5" aria-hidden />
                {phone.phoneFormatted}
              </a>
              <button
                type="button"
                onClick={onCopyPhone}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900"
              >
                <Copy className="h-4 w-4" aria-hidden />
                {phoneCopied ? t('phoneCopied') : t('copyPhone')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onReveal}
              disabled={revealing}
              aria-busy={revealing}
              className="btn-shine inline-flex items-center justify-center gap-2 rounded-md bg-brand-red-500 px-4 py-3 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-red-600 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {revealing ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
              ) : (
                <Phone className="h-5 w-5" aria-hidden />
              )}
              {revealing ? t('revealing') : t('showPhone')}
            </button>
          )
        ) : (
          <div className="rounded-md border border-neutral-200 bg-neutral-50 px-4 py-3">
            <p className="text-sm font-semibold text-neutral-800">{t('noPhone')}</p>
            <p className="mt-1 text-xs text-neutral-600">{t('noPhoneHint')}</p>
          </div>
        )}

        {/* Плашка «номер не подтверждён» видна сразу, ещё до раскрытия номера:
            предупреждать нужно до звонка, а не после. */}
        {showUnverifiedWarning ? (
          <div
            role="note"
            className="flex items-start gap-2 rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">{t('unverifiedPhone')}</p>
              <p className="mt-0.5">{t('unverifiedPhoneHint')}</p>
            </div>
          </div>
        ) : null}

        {hasContactPhone && contactPhoneVerified ? (
          <p className="text-xs font-medium text-success-700">{t('phoneVerified')}</p>
        ) : null}

        {revealError ? (
          <p role="alert" className="text-sm text-danger">
            {revealError}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void onMessage()}
          disabled={chatLoading}
          aria-busy={chatLoading}
          className={messageButtonClass}
        >
          {chatLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          ) : (
            <MessageCircle className="h-5 w-5" aria-hidden />
          )}
          {t('message')}
        </button>

        {chatError ? (
          <p role="alert" className="text-sm text-danger">
            {chatError}
          </p>
        ) : null}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => toggleFavorite(listingShortId)}
            aria-pressed={favorite}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${
              favorite
                ? 'border-brand-accent-500 bg-brand-accent-50 text-brand-accent-700'
                : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            <HeartIcon filled={favorite} className="h-4 w-4" />
            {favorite ? t('favoriteAdded') : t('favorite')}
          </button>

          <button
            type="button"
            onClick={onShare}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-neutral-300 bg-white px-3 py-2.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <Share2 className="h-4 w-4" aria-hidden />
            {shareToast ? t('shareCopied') : t('share')}
          </button>
        </div>
      </div>
    </div>
  );
}
