-- [track-O4] ListingPhoto.blurredAt: отметка, что воркер photo-blur завершил
-- обработку (наложил blur на номера/лица). NULL = обработка ещё не выполнена
-- или была пропущена (stub-режим при отсутствии ONNX-моделей).

ALTER TABLE "ListingPhoto"
    ADD COLUMN "blurredAt" TIMESTAMP(3);
