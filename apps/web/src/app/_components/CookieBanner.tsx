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
      className="fixed inset-x-0 bottom-0 z-50 border-t border-neutral-200 bg-white shadow-lg"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:py-3">
        <p className="flex-1 text-sm text-neutral-700">
          {t('text')}{' '}
          <Link href="/legal/cookies" className="font-medium text-sky-600 underline hover:text-sky-700">
            {t('more')}
          </Link>
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-shrink-0">
          <Button variant="ghost" size="sm" onClick={essentialOnly}>
            {t('essentialOnly')}
          </Button>
          <Button variant="primary" size="sm" onClick={accept}>
            {t('accept')}
          </Button>
        </div>
      </div>
    </div>
  );
}
