'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PriceChart } from './PriceChart';

interface PriceHistorySectionProps {
  listingId: string;
  className?: string;
}

export function PriceHistorySection({ listingId, className }: PriceHistorySectionProps) {
  const t = useTranslations('priceHistory');
  const [open, setOpen] = useState(false);

  return (
    <section className={className} aria-labelledby="price-history-heading">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="price-history-panel"
        className="flex w-full items-center justify-between border-b border-neutral-200 py-3 text-left"
      >
        <h2 id="price-history-heading" className="text-lg font-semibold text-neutral-900">
          {t('title')}
        </h2>
        {open ? (
          <ChevronUp className="h-5 w-5 text-neutral-500" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-5 w-5 text-neutral-500" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div id="price-history-panel" className="pt-4">
          <PriceChart listingId={listingId} />
        </div>
      )}
    </section>
  );
}
