'use client';

import { Button } from '@avto05/ui';
import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

export default function SearchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('search.error');

  useEffect(() => {
     
    console.error('[search] page error', error);
  }, [error]);

  return (
    <div className="container-content py-12">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-lg border border-neutral-200 bg-white p-8 text-center">
        <AlertTriangle className="h-10 w-10 text-brand-red-500" aria-hidden />
        <h2 className="text-lg font-semibold text-neutral-900">{t('title')}</h2>
        <p className="text-sm text-neutral-600">{t('description')}</p>
        <Button type="button" variant="primary" size="md" onClick={reset}>
          {t('retry')}
        </Button>
      </div>
    </div>
  );
}
