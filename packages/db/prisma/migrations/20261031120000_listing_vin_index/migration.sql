-- VIN-поиск для защиты от дублей объявлений.
CREATE INDEX IF NOT EXISTS "Listing_vin_idx" ON "Listing"("vin");
