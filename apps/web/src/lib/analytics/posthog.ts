'use client';

import type { PostHog } from 'posthog-js';

import { hasAnalyticsConsent, writeAnalyticsConsent } from './consent';

import { publicEnv } from '@/lib/env';

export type AnalyticsProps = Record<string, unknown>;

type Queued = (client: PostHog) => void;

let client: PostHog | null = null;
let loading: Promise<PostHog> | null = null;
let initialized = false;
let queue: Queued[] = [];

export { hasAnalyticsConsent };

async function loadClient(): Promise<PostHog> {
  // posthog-js тяжёлый: грузим только после согласия, а не в общем бандле.
  loading ??= import('posthog-js').then((mod) => mod.default);
  client = await loading;
  return client;
}

function flush(): void {
  if (!client || !initialized) return;
  const pending = queue;
  queue = [];
  for (const fn of pending) fn(client);
}

export function setAnalyticsConsent(granted: boolean): void {
  if (typeof window === 'undefined') return;
  writeAnalyticsConsent(granted);
  if (granted && !initialized) {
    initPostHog();
    return;
  }
  if (!client) return;
  if (!granted) {
    queue = [];
    client.opt_out_capturing();
  } else {
    client.opt_in_capturing();
    flush();
  }
}

export function initPostHog(): void {
  if (typeof window === 'undefined') return;
  if (initialized) return;
  if (!publicEnv.NEXT_PUBLIC_POSTHOG_KEY) return;
  if (!hasAnalyticsConsent()) return;

  initialized = true;
  void loadClient().then((ph) => {
    ph.init(publicEnv.NEXT_PUBLIC_POSTHOG_KEY, {
      api_host: publicEnv.NEXT_PUBLIC_POSTHOG_HOST,
      person_profiles: 'identified_only',
      capture_pageview: false,
      capture_pageleave: true,
      opt_out_capturing_by_default: false,
    });
    flush();
  });
}

export function isAnalyticsActive(): boolean {
  return initialized && hasAnalyticsConsent();
}

export function track(event: string, props?: AnalyticsProps): void {
  if (!isAnalyticsActive()) return;
  if (client) {
    client.capture(event, props);
    return;
  }
  queue.push((ph) => ph.capture(event, props));
}

export function identify(distinctId: string, traits?: AnalyticsProps): void {
  if (!isAnalyticsActive()) return;
  if (client) {
    client.identify(distinctId, traits);
    return;
  }
  queue.push((ph) => ph.identify(distinctId, traits));
}

export function reset(): void {
  if (!initialized || !client) return;
  client.reset();
}

export function __resetForTests(): void {
  initialized = false;
  client = null;
  loading = null;
  queue = [];
}
