import { z } from 'zod';

import { PromotionDto } from './billing.js';
import { DateTime, Id, Money, ShortId } from './common.js';
import { Currency, ListingStatus } from './enums.js';
import { ListingPhotoDto } from './listings.js';

export const RecentlyViewedAddRequest = z
  .object({
    listingId: Id,
  })
  .openapi('RecentlyViewedAddRequest');

export const RecentlyViewedSyncItem = z
  .object({
    listingId: Id,
    viewedAt: z.number().int().nonnegative(),
  })
  .openapi('RecentlyViewedSyncItem');

export const RecentlyViewedSyncRequest = z
  .object({
    items: z.array(RecentlyViewedSyncItem).max(100),
  })
  .openapi('RecentlyViewedSyncRequest');

export const RecentlyViewedSyncResponse = z
  .object({
    merged: z.number().int().nonnegative(),
    kept: z.number().int().nonnegative(),
  })
  .openapi('RecentlyViewedSyncResponse');

export const RecentlyViewedItem = z
  .object({
    id: Id,
    shortId: ShortId,
    title: z.string(),
    price: Money,
    currency: Currency,
    status: ListingStatus,
    // [contract-change 2026-10-31] Независимые продвижения с их сроками.
    promotions: z.array(PromotionDto),
    primaryPhoto: ListingPhotoDto.nullable(),
    viewedAt: DateTime,
  })
  .openapi('RecentlyViewedItem');

export const RecentlyViewedListQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .openapi('RecentlyViewedListQuery');

export const RecentlyViewedListResponse = z
  .object({
    items: z.array(RecentlyViewedItem),
    total: z.number().int().nonnegative(),
  })
  .openapi('RecentlyViewedListResponse');
