# CHANGELOG — track-O5 VIN OCR

## 2026-05-04

### Added

- `POST /v1/vin/recognize` — бесплатное распознавание VIN с фотографии. Pipeline:
  `sharp` (auto-rotate, grayscale, normalize, resize 1600px, max 2048×2048) →
  `tesseract.js` (eng, PSM 11, whitelist VIN-символов) → regex
  `[A-HJ-NPR-Z0-9]{17}` со sliding window и подменой OCR-конфузий
  `I→1 / O→0 / Q→0` → ISO 3779 checksum.
- Модуль `apps/api/src/modules/vin-ocr/` — `VinOcrController` + `VinOcrService`
  + `TesseractOcrEngine` (DI-абстрагированный через `OCR_ENGINE` token —
  заменяемый в юнит-тестах).
- Изолированный `vin-checksum.ts` с тестами на 11 кейсов (включая чек-цифру
  `X`, подмену цифры, длину/алфавит).
- Redis-кэш `vin-ocr:<sha256(image)>` с TTL `VIN_OCR_CACHE_TTL_SEC` (default
  3600 сек).
- Throttle `30 rpm` на IP, лимиты multipart: 10 MiB / 1 файл / 5 полей.
- `@avto05/validators`: `VinOcrCandidate`, `VinOcrRecognizeResponse`,
  `VIN_OCR_ALLOWED_MIME`.
- ENV: `VIN_OCR_LANG=eng`, `VIN_OCR_CACHE_TTL_SEC=3600` — добавлены в схему
  и в оба `.env.example` (root и `apps/api/`).
- Документация: `apps/api/src/modules/vin-ocr/README.md`, секция
  «VIN — декодирование и распознавание» в `docs/API.md`.
- Тесты: `vin-checksum.spec.ts` (11), `vin-ocr.service.spec.ts` (8 — pipeline
  + Redis-кэш + extractCandidates), `vin-ocr.controller.spec.ts` (4 — HTTP
  layer через `fastify.inject` с `@fastify/multipart`, OCR замокан).

### Changed

- `apps/api/src/main.ts` — регистрация `@fastify/multipart` (нужно для
  `POST /vin/recognize`; глобально, лимит fileSize 10 MiB на уровне парсера
  как верхняя граница).
- `apps/api/src/app.module.ts` — добавлен `VinOcrModule`.

### Notes / отклонения

- Задача исходно предлагала `multer`, но проект на Fastify (NestJS+Fastify
  адаптер) — поэтому использован `@fastify/multipart` (MIT, free). Это
  каноничный путь для Nest+Fastify; multer работает только с Express. Это
  не выходит за разрешения трека (free-licensed deps).
- Pre-existing typecheck error в `listings.service.spec.ts:133` (track D-3,
  `ListingsService` ctor ждёт 5 аргументов, передано 4) — не моего трека,
  не правил.
- Pre-existing eslint warnings в `listings/search-index-events.service.ts`
  (import/order) — не моего трека.
- Tesseract.js при первом запуске тянет `eng.traineddata` из CDN
  (`tessdata.projectnaptha.com`). В offline-CI `vin-ocr.controller.spec.ts`
  hermetic — OCR замокан через `OcrEngine` interface; реальная инициализация
  worker'а тестируется только при ручном e2e через
  `__tests__/fixtures/gen-fixtures.ts`.
