-- [W9] Review.reply / Review.repliedAt: ответ продавца на отзыв.
-- Один ответ на отзыв (повторный POST обновляет существующий). Длина текста
-- ограничена в БД (2000 символов) и продублирована в Zod-валидаторе.
-- NULLable: исторические отзывы остаются без ответа.

ALTER TABLE "Review"
    ADD COLUMN "reply" VARCHAR(2000),
    ADD COLUMN "repliedAt" TIMESTAMP(3);
