'use client';

import { useEffect } from 'react';

import { meApi } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { getAccessToken } from '@/lib/api/token-store';
import { hasSessionMarker } from '@/lib/auth/session-marker';
import { pushRecentlyViewed } from '@/lib/recently-viewed/useRecentlyViewed';

interface RecentlyViewedTrackerProps {
  listingId: string;
}

export function RecentlyViewedTracker({ listingId }: RecentlyViewedTrackerProps) {
  useEffect(() => {
    if (!listingId) return;

    // Без токена и без cookie-сессии незачем ходить в /me: гость получит 401.
    if (!getAccessToken() && !hasSessionMarker()) {
      pushRecentlyViewed(listingId, { authenticated: false });
      return;
    }

    let cancelled = false;
    meApi
      .get()
      .then(() => {
        if (!cancelled) pushRecentlyViewed(listingId, { authenticated: true });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          pushRecentlyViewed(listingId, { authenticated: false });
          return;
        }
        // На прочих ошибках (network) — пишем хотя бы локально, чтобы не терять историю.
        pushRecentlyViewed(listingId, { authenticated: false });
      });
    return () => {
      cancelled = true;
    };
  }, [listingId]);

  return null;
}
