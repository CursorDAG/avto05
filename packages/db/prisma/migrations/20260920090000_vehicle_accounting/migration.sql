-- Explicit vehicle accounting type for Russian and Kyrgyz registrations.
CREATE TYPE "VehicleAccounting" AS ENUM ('RU', 'KG_GTD', 'KG_TPO', 'KG_QUOTA');

ALTER TABLE "Listing"
ADD COLUMN "vehicleAccounting" "VehicleAccounting" NOT NULL DEFAULT 'RU';

UPDATE "Listing"
SET "vehicleAccounting" = 'KG_TPO'
WHERE "customsCleared" = false;
