-- 0004_listing_similar_index
-- Композитный индекс под GET /listings/:id/similar (трек C5):
-- WHERE status='PUBLISHED' AND brandId=? AND modelId=? AND year BETWEEN ? AND ?
-- Покрывает также step 3 деградации (без modelId) через leading-prefix
-- (brandId, modelId), но не по (brandId, year) — там фоллбэк на
-- @@index([brandId, modelId, year]) уже есть.

CREATE INDEX IF NOT EXISTS "Listing_brandId_modelId_status_year_idx"
  ON "Listing" ("brandId", "modelId", "status", "year");
