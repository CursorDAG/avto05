'use client';

import { useTrackListingView } from '@/lib/analytics/hooks';

interface ListingViewTrackerProps {
  listingId: string;
  categoryId?: string;
  price?: number | string;
}

export function ListingViewTracker({ listingId, categoryId, price }: ListingViewTrackerProps): null {
  useTrackListingView(listingId, {
    ...(categoryId ? { categoryId } : {}),
    ...(price !== undefined ? { price } : {}),
  });
  return null;
}
