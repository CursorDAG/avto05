'use client';

import { Suspense, useEffect, type ReactNode } from 'react';

import { usePageViewTracker } from './hooks';
import { initPostHog } from './posthog';

function PageViewTracker(): null {
  usePageViewTracker();
  return null;
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    initPostHog();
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
