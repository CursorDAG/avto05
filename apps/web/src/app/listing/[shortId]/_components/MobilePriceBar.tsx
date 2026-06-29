'use client';

import { ArrowUp } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface MobilePriceBarProps {
  price: string;
  currency: string;
}

function formatPrice(raw: string | number, currency: string): string {
  const num = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(num)) return String(raw);
  const n = Math.round(num);
  const formatted = new Intl.NumberFormat('ru-RU').format(n);
  const sym = currency === 'RUB' ? '₽' : currency;
  return `${formatted} ${sym}`;
}

export function MobilePriceBar({ price, currency }: MobilePriceBarProps) {
  const t = useTranslations('listing.detail.price');
  function scrollToPrice(): void {
    const el = document.getElementById('price-card');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_-6px_rgba(0,0,0,0.12)] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
        <span className="text-xl font-bold text-neutral-900 tnum">
          {formatPrice(price, currency)}
        </span>
        <button
          type="button"
          onClick={scrollToPrice}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-brand-red-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <ArrowUp className="h-4 w-4" aria-hidden />
          {t('contact')}
        </button>
      </div>
    </div>
  );
}
