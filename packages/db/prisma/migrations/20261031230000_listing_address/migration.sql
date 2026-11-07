-- [contract-change 2026-10-31] Адрес/ориентир объявления.
-- Свободный текст: геокодера нет, поэтому карта на карточке строится
-- по строке адреса и городу (см. apps/web/src/lib/map.ts).
ALTER TABLE "Listing" ADD COLUMN "address" TEXT;
