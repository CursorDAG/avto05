'use client';

import { useEffect } from 'react';

import { addSearchSnapshot } from '@/lib/personalization/searchHistory';

interface ListingHistoryTrackerProps {
  brandId: string | null;
  modelId: string | null;
  categoryId: string;
  regionId: string;
  cityId: string;
  price: number | string;
}

export function ListingHistoryTracker({
  brandId,
  modelId,
  categoryId,
  regionId,
  cityId,
  price,
}: ListingHistoryTrackerProps): null {
  useEffect(() => {
    const priceNum = typeof price === 'string' ? Number.parseFloat(price) : price;
    const hasPrice = Number.isFinite(priceNum) && priceNum > 0;
    addSearchSnapshot({
      ...(brandId ? { brandId } : {}),
      ...(modelId ? { modelId } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(regionId ? { regionId } : {}),
      ...(cityId ? { cityId } : {}),
      ...(hasPrice ? { priceFrom: Math.round(priceNum), priceTo: Math.round(priceNum) } : {}),
    });
  }, [brandId, modelId, categoryId, regionId, cityId, price]);
  return null;
}
