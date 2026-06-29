-- CreateEnum
CREATE TYPE "ListingKind" AS ENUM ('VEHICLE', 'PART', 'WHEEL', 'PART_REQUEST');

-- CreateEnum
CREATE TYPE "PartCondition" AS ENUM ('NEW', 'USED', 'REFURBISHED', 'FOR_REPAIR');

-- CreateEnum
CREATE TYPE "PartOriginality" AS ENUM ('OEM', 'ORIGINAL', 'AFTERMARKET', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "DealerType" AS ENUM ('DEALERSHIP', 'DISMANTLING', 'PARTS_SHOP', 'SERVICE_STATION');

-- AlterTable
ALTER TABLE "DealerProfile" ADD COLUMN     "type" "DealerType" NOT NULL DEFAULT 'DEALERSHIP';

-- AlterTable
ALTER TABLE "Listing" ADD COLUMN     "kind" "ListingKind" NOT NULL DEFAULT 'VEHICLE',
ADD COLUMN     "partBrand" TEXT,
ADD COLUMN     "partCategorySlug" TEXT,
ADD COLUMN     "partCondition" "PartCondition",
ADD COLUMN     "partNumber" TEXT,
ADD COLUMN     "partOriginality" "PartOriginality";

-- CreateTable
CREATE TABLE "ListingPartCompat" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "modelId" TEXT,
    "generationId" TEXT,
    "yearFrom" INTEGER,
    "yearTo" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingPartCompat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ListingPartCompat_brandId_modelId_idx" ON "ListingPartCompat"("brandId", "modelId");

-- CreateIndex
CREATE INDEX "ListingPartCompat_listingId_idx" ON "ListingPartCompat"("listingId");

-- CreateIndex
CREATE INDEX "DealerProfile_type_status_idx" ON "DealerProfile"("type", "status");

-- CreateIndex
CREATE INDEX "Listing_kind_status_publishedAt_idx" ON "Listing"("kind", "status", "publishedAt");

-- CreateIndex
CREATE INDEX "Listing_partNumber_idx" ON "Listing"("partNumber");

-- CreateIndex
CREATE INDEX "Listing_kind_partCategorySlug_status_idx" ON "Listing"("kind", "partCategorySlug", "status");

-- AddForeignKey
ALTER TABLE "ListingPartCompat" ADD CONSTRAINT "ListingPartCompat_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingPartCompat" ADD CONSTRAINT "ListingPartCompat_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingPartCompat" ADD CONSTRAINT "ListingPartCompat_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "Model"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingPartCompat" ADD CONSTRAINT "ListingPartCompat_generationId_fkey" FOREIGN KEY ("generationId") REFERENCES "Generation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
