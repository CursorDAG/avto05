'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

interface ListingErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ListingError({ error, reset }: ListingErrorProps) {
  const t = useTranslations('listing.detail.errors');
  useEffect(() => {
    console.error('listing/[shortId] error', error);
  }, [error]);

  return (
    <main className="container-content flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <h1 className="text-3xl font-bold text-neutral-900">{t('title')}</h1>
      <p className="mt-3 max-w-md text-neutral-600">{t('body')}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex items-center justify-center rounded-md bg-brand-red-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
      >
        {t('retry')}
      </button>
    </main>
  );
}
