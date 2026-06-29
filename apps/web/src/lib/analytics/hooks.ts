'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

import { track } from './posthog';

export function useTrackListingView(
  listingId: string,
  props?: Record<string, unknown>,
): void {
  const serialized = props ? JSON.stringify(props) : '';
  useEffect(() => {
    track('listing_viewed', { listingId, ...(serialized ? JSON.parse(serialized) : {}) });
  }, [listingId, serialized]);
}

export function usePageViewTracker(): void {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url =
      pathname +
      (searchParams && searchParams.toString() ? `?${searchParams.toString()}` : '');
    track('$pageview', { $current_url: window.location.href, pathname, url });
  }, [pathname, searchParams]);
}
