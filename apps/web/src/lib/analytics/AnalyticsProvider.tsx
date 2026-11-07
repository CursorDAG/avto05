'use client';

import { Suspense, useEffect, type ReactNode } from 'react';

import { usePageViewTracker } from './hooks';
import { hasAnalyticsConsent, initPostHog } from './posthog';

function PageViewTracker(): null {
  usePageViewTracker();
  return null;
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Без согласия не тянем posthog-js: он грузится отдельным чанком после accept.
    if (hasAnalyticsConsent()) initPostHog();
  }, []);

  return (
    <>
      <Suspense fallback={null}>
        <PageViewTracker />
      </Suspense>
      {children}
    </>
  );
}
