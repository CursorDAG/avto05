-- [phase-2.5 #6] Message.flaggedPii: дискретное boolean-поле для PII-флага.
-- До этой миграции PII-сигнал хранился как Message.systemType = 'CONTACT_SHARED'
-- (workaround трека G, см. HANDOVER-track-G.md). Бэкфилим существующие записи,
-- systemType остаётся свободным под другие будущие system-типы.

ALTER TABLE "Message" ADD COLUMN "flaggedPii" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Message" SET "flaggedPii" = true WHERE "systemType" = 'CONTACT_SHARED';
