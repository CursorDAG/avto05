'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { clearSearchHistory } from '@/lib/personalization/searchHistory';

export function ClearHistoryButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const t = useTranslations('home.personalized');

  return (
    <button
      type="button"
      onClick={() => {
        clearSearchHistory();
        startTransition(() => {
          router.refresh();
        });
      }}
      disabled={isPending}
      className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition-colors hover:text-brand-red-600 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden />
      {t('clearHistory')}
    </button>
  );
}
