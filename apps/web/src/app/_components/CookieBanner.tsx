'use client';

import { Button } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { setAnalyticsConsent } from '@/lib/analytics/posthog';

const CONSENT_KEY = 'avto05.cookieConsent';

type ConsentValue = 'all' | 'essential';

function readConsent(): ConsentValue | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (raw === 'all' || raw === 'essential') return raw;
    return null;
  } catch {
    return null;
  }
}

function writeConsent(value: ConsentValue): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* localStorage недоступен — silent no-op */
  }
}

export function CookieBanner() {
  const t = useTranslations('cookie');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (readConsent() === null) {
      setVisible(true);
    }
  }, []);

  function accept(): void {
    writeConsent('all');
    setAnalyticsConsent(true);
    setVisible(false);
  }

  function essentialOnly(): void {
    writeConsent('essential');
    setAnalyticsConsent(false);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={t('aria')}
      // До lg снизу живёт BottomNav/MobilePriceBar (h-16, z-40): баннер поднят
      // над ними, иначе кнопки навигации не нажать. На десктопе — вплотную к низу.
      className="fixed inset-x-3 bottom-20 z-50 rounded-lg border border-neutral-200 bg-white shadow-lg lg:inset-x-0 lg:bottom-0 lg:rounded-none lg:border-x-0 lg:border-b-0"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3">
        <p className="flex-1 text-xs leading-5 text-neutral-700 sm:text-sm sm:leading-5">
          {t('text')}{' '}
          <Link
            prefetch={false}
            href="/legal/cookies"
            className="font-medium text-info-600 underline hover:text-info-700"
          >
            {t('more')}
          </Link>
        </p>
        <div className="flex flex-row gap-2 sm:flex-shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="min-w-0 flex-1 px-2 text-xs sm:flex-none sm:px-3 sm:text-sm"
            onClick={essentialOnly}
          >
            {t('essentialOnly')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="min-w-0 flex-1 px-3 sm:flex-none"
            onClick={accept}
          >
            {t('accept')}
          </Button>
        </div>
      </div>
    </div>
  );
}
