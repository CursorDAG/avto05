-- [phase-2.5 #1] AdminConfig: универсальный key-value стор для runtime-флагов
-- модерации/антифрода. Заменяет ENV-источник правды для тех ключей, которые
-- модераторы должны переключать без рестарта API. ENV остаётся initial-default
-- при первом сидинге.

CREATE TABLE "AdminConfig" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AdminConfig_key_key" ON "AdminConfig"("key");

ALTER TABLE "AdminConfig"
    ADD CONSTRAINT "AdminConfig_updatedById_fkey"
    FOREIGN KEY ("updatedById") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
