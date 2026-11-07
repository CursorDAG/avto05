'use client';

import { Copy, Loader2, MessageCircle, Phone, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { HeartIcon } from '@/components/favorites/HeartIcon';
import { listingsApi, type ContactRevealResult } from '@/lib/api/listings';
import { getFavorites, subscribeFavorites, toggleFavorite } from '@/lib/favorites';

interface PriceCardProps {
  listingShortId: string;
  price: string;
  currency: string;
  isNegotiable: boolean;
  isExchange: boolean;
  customsCleared: boolean;
  shareUrl: string;
  shareTitle: string;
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
  listingShortId,
  price,
  currency,
  isNegotiable,
  isExchange,
  customsCleared,
  shareUrl,
  shareTitle,
}: PriceCardProps) {
  const t = useTranslations('listing.detail.price');
  const [phone, setPhone] = useState<ContactRevealResult | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [phoneCopied, setPhoneCopied] = useState(false);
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
    } catch {
      setRevealError(t('revealError'));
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
        {phone ? (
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
        )}

        {revealError ? (
          <p role="alert" className="text-sm text-danger">
            {revealError}
          </p>
        ) : null}

        <button
          type="button"
          className="inline-flex items-center justify-center gap-2 rounded-md border border-neutral-300 bg-white px-4 py-3 text-sm font-semibold text-neutral-800 transition hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <MessageCircle className="h-5 w-5" aria-hidden />
          {t('message')}
        </button>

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
