-- [contract-change 2026-12-03] Контактный телефон объявления стал необязательным.
-- До этого телефон жил только в VerifiedPhone и выдавался через contact-reveal,
-- а submit без подтверждённого номера блокировался guard'ом. Теперь продавец
-- может указать номер прямо в объявлении (или не указывать вовсе).
ALTER TABLE "Listing" ADD COLUMN "contactPhone" TEXT;

-- Бэкфилл для уже опубликованных объявлений: до миграции их контактом был
-- подтверждённый номер автора. Без этого у существующих карточек пропала бы
-- кнопка звонка. Берём primary, иначе самый свежий подтверждённый номер.
UPDATE "Listing" AS l
SET "contactPhone" = v."phone"
FROM (
    SELECT DISTINCT ON ("userId") "userId", "phone"
    FROM "VerifiedPhone"
    ORDER BY "userId", "isPrimary" DESC, "verifiedAt" DESC
) AS v
WHERE v."userId" = l."authorId"
  AND l."contactPhone" IS NULL;
