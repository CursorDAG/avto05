import { beforeEach, describe, expect, it, vi } from 'vitest';

import { __getStubCalls, __resetStub } from '../../../test-stubs/posthog-js';

vi.mock('@/lib/env', () => ({
  publicEnv: {
    NEXT_PUBLIC_POSTHOG_KEY: 'phc_test',
    NEXT_PUBLIC_POSTHOG_HOST: 'https://eu.posthog.com',
    NEXT_PUBLIC_API_URL: 'http://localhost:4000/v1',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
  },
}));

import {
  __resetForTests,
  hasAnalyticsConsent,
  identify,
  initPostHog,
  setAnalyticsConsent,
  track,
} from './posthog';

beforeEach(() => {
  __resetStub();
  window.localStorage.clear();
  __resetForTests();
});

describe('analytics/posthog — consent gating', () => {
  it('без consent track() не отправляет событий', () => {
    initPostHog();
    track('listing_viewed', { listingId: 'l1' });
    expect(__getStubCalls().capture).toEqual([]);
  });

  it('после setAnalyticsConsent(true) track() проксирует в posthog', async () => {
    setAnalyticsConsent(true);
    await vi.waitFor(() => expect(__getStubCalls().init).toHaveLength(1));
    track('listing_viewed', { listingId: 'l1' });
    await vi.waitFor(() =>
      expect(__getStubCalls().capture).toEqual([['listing_viewed', { listingId: 'l1' }]]),
    );
  });

  it('setAnalyticsConsent(false) после true — opt_out и track молчит', async () => {
    setAnalyticsConsent(true);
    await vi.waitFor(() => expect(__getStubCalls().init).toHaveLength(1));
    setAnalyticsConsent(false);
    expect(__getStubCalls().opt_out_capturing).toBeGreaterThan(0);
    track('listing_viewed', { listingId: 'l1' });
    expect(__getStubCalls().capture).toEqual([]);
  });

  it('hasAnalyticsConsent читает localStorage', () => {
    expect(hasAnalyticsConsent()).toBe(false);
    window.localStorage.setItem('avto05:analytics-consent', 'true');
    expect(hasAnalyticsConsent()).toBe(true);
  });

  it('identify требует consent', async () => {
    identify('u1');
    expect(__getStubCalls().identify).toEqual([]);
    setAnalyticsConsent(true);
    await vi.waitFor(() => expect(__getStubCalls().init).toHaveLength(1));
    identify('u1', { email: 'a@b.c' });
    await vi.waitFor(() =>
      expect(__getStubCalls().identify).toEqual([['u1', { email: 'a@b.c' }]]),
    );
  });
});
