-- [track-N] PriceHistory: выделенная типизированная история изменения
-- Listing.price. Записывается ListingsService.update в той же транзакции,
-- когда фактическая цена/валюта меняется. ListingHistory PRICE_CHANGED
-- остаётся в audit log, но публичный график читает только PriceHistory.

CREATE TABLE "PriceHistory" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "oldPrice" DECIMAL(14,2) NOT NULL,
    "newPrice" DECIMAL(14,2) NOT NULL,
    "currency" "Currency" NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PriceHistory_listingId_changedAt_idx"
    ON "PriceHistory"("listingId", "changedAt" DESC);

ALTER TABLE "PriceHistory"
    ADD CONSTRAINT "PriceHistory_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "Listing"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
