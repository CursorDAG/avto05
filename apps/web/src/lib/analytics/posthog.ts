'use client';

import posthog from 'posthog-js';

import { hasAnalyticsConsent, writeAnalyticsConsent } from './consent';

import { publicEnv } from '@/lib/env';

export type AnalyticsProps = Record<string, unknown>;

let initialized = false;

export { hasAnalyticsConsent };

export function setAnalyticsConsent(granted: boolean): void {
  if (typeof window === 'undefined') return;
  writeAnalyticsConsent(granted);
  if (granted && !initialized) {
    initPostHog();
  }
  if (!granted && initialized) {
    posthog.opt_out_capturing();
  } else if (granted && initialized) {
    posthog.opt_in_capturing();
  }
}

export function initPostHog(): void {
  if (typeof window === 'undefined') return;
  if (initialized) return;
  if (!publicEnv.NEXT_PUBLIC_POSTHOG_KEY) return;

  posthog.init(publicEnv.NEXT_PUBLIC_POSTHOG_KEY, {
    api_host: publicEnv.NEXT_PUBLIC_POSTHOG_HOST,
    person_profiles: 'identified_only',
    capture_pageview: false,
    capture_pageleave: true,
    opt_out_capturing_by_default: !hasAnalyticsConsent(),
    loaded: (ph) => {
      if (!hasAnalyticsConsent()) {
        ph.opt_out_capturing();
      }
    },
  });
  initialized = true;
}

export function isAnalyticsActive(): boolean {
  return initialized && hasAnalyticsConsent();
}

export function track(event: string, props?: AnalyticsProps): void {
  if (!isAnalyticsActive()) return;
  posthog.capture(event, props);
}

export function identify(distinctId: string, traits?: AnalyticsProps): void {
  if (!isAnalyticsActive()) return;
  posthog.identify(distinctId, traits);
}

export function reset(): void {
  if (!initialized) return;
  posthog.reset();
}

export function __resetForTests(): void {
  initialized = false;
}
