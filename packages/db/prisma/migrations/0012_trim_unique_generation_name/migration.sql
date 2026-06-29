-- Idempotent seed для Trim (Generation+Trim под топ-моделей рынка СКФО).
-- Без unique-ключа повторный seed.upsert не работает: нужен составной ключ.

CREATE UNIQUE INDEX "Trim_generationId_name_key" ON "Trim"("generationId", "name");
