-- 0003_listing_history_action_index
-- Performance index for /listings/:id/price-history (and future audit-log filters
-- by action). Only PRICE_CHANGED rows are projected publicly, but keeping the
-- index generic over `action` so other history queries (moderation timelines)
-- benefit too.

CREATE INDEX IF NOT EXISTS "ListingHistory_listingId_action_createdAt_idx"
  ON "ListingHistory" ("listingId", "action", "createdAt" DESC);
