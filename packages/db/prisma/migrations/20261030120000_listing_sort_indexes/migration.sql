-- [perf] Индексы под сортировки публичной выдачи (цена/пробег/год).
CREATE INDEX IF NOT EXISTS "Listing_status_price_idx" ON "Listing"("status", "price");
CREATE INDEX IF NOT EXISTS "Listing_status_mileage_idx" ON "Listing"("status", "mileage");
CREATE INDEX IF NOT EXISTS "Listing_status_year_idx" ON "Listing"("status", "year");
