-- [contract-change 2026-10-31] Независимые продвижения объявления.
--
-- До этого Listing хранил одну «ступень» продвижения в полях
-- (promotionType, promotedUntil). Из-за этого «Срочно» и «ТОП» не могли быть
-- активны одновременно: второе применение перезаписывало первое (а бонусный
-- кредит при этом списывался). Теперь каждое продвижение — отдельная запись
-- ListingPromotion со своим сроком until; один тип на листинг (повторное
-- применение того же типа продлевает срок).

CREATE TABLE "ListingPromotion" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "type" "PromotionType" NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ListingPromotion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ListingPromotion_listingId_type_key" ON "ListingPromotion"("listingId", "type");
CREATE INDEX "ListingPromotion_type_until_idx" ON "ListingPromotion"("type", "until");
CREATE INDEX "ListingPromotion_until_idx" ON "ListingPromotion"("until");

ALTER TABLE "ListingPromotion" ADD CONSTRAINT "ListingPromotion_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Переносим действующие продвижения из legacy-полей: до контракта на листинг
-- было не больше одной записи, поэтому конфликтов по (listingId, type) нет.
INSERT INTO "ListingPromotion" ("id", "listingId", "type", "until", "createdAt", "updatedAt")
SELECT
    md5(random()::text || clock_timestamp()::text || l."id"),
    l."id",
    l."promotionType",
    l."promotedUntil",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Listing" AS l
WHERE l."promotionType" IS NOT NULL
  AND l."promotedUntil" IS NOT NULL;

DROP INDEX IF EXISTS "Listing_promotionType_promotedUntil_idx";
ALTER TABLE "Listing" DROP COLUMN "promotionType";
ALTER TABLE "Listing" DROP COLUMN "promotedUntil";
