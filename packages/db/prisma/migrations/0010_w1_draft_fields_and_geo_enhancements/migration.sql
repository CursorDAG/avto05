-- [W1] DRAFT relaxation + geo enhancements
--
-- 1) Region.priorityWeight — кастомная сортировка регионов:
--    Дагестан=100, Чечня=99, Ингушетия=98, остальные СКФО=95,
--    Москва=90, СПб=89, Татарстан=85, прочие=0 (алфавит).
-- 2) City.type (SettlementType) — тип населённого пункта (CITY/TOWN/PGT/
--    VILLAGE/SELO/AUL/STANITSA/KHUTOR). Дефолт CITY для существующих.
-- 3) Listing.* — поля, опциональные на DRAFT, переводятся в NULLABLE.
--    Полнота проверяется в state-machine при переходе DRAFT → SUBMITTED.

-- 1. Enum SettlementType
CREATE TYPE "SettlementType" AS ENUM (
    'CITY', 'TOWN', 'PGT', 'VILLAGE', 'SELO', 'AUL', 'STANITSA', 'KHUTOR'
);

-- 2. Region.priorityWeight
ALTER TABLE "Region" ADD COLUMN "priorityWeight" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Region_priorityWeight_name_idx" ON "Region" ("priorityWeight", "name");

-- 3. City.type
ALTER TABLE "City" ADD COLUMN "type" "SettlementType" NOT NULL DEFAULT 'CITY';

-- 4. Listing — relax NOT NULL для полей DRAFT
ALTER TABLE "Listing" ALTER COLUMN "brandId" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "brandName" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "modelId" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "modelName" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "year" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "mileage" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "bodyType" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "fuelType" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "transmission" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "drive" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "color" DROP NOT NULL;
ALTER TABLE "Listing" ALTER COLUMN "condition" DROP NOT NULL;
