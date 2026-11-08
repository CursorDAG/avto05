# @avto05/worker

BullMQ-воркер для фоновых задач Avto05.ru. Минималистичный shell без NestJS:
Redis + Postgres + S3 + sharp.

## Запуск

```bash
pnpm --filter @avto05/worker dev      # tsx watch
pnpm --filter @avto05/worker start    # node dist/main.js (после build)
pnpm --filter @avto05/worker build
```

## Очереди

Реестр имён — `packages/types/src/queues.ts` (`QUEUES`). Не менять
без drain активных job-ов в проде, иначе старые job-ы потеряются.

| Очередь          | Owner-трек | Назначение                                       |
| ---------------- | ---------- | ------------------------------------------------ |
| `listing.image`  | C          | sharp pipeline + dHash + S3 upload вариантов     |
| `listing.expire` | C (C6)     | cron-проверка 60-дневных PUBLISHED → EXPIRED     |
| `mail`           | A          | транзакционная почта (UniSender Go / SMTP)        |
| `mail.mx-check`  | A          | резолв MX перед регистрацией                     |
| `whatsapp.otp`   | A          | OTP через Green API                               |
| `search.index`   | D          | (re)индексация Listing в Meilisearch             |

В этой версии воркера реализованы `listing.image` и `listing.expire`.
Остальные имена зарезервированы — другие треки добавляют свои Worker-
инстансы по этим ключам.

## Pipeline `listing.image`

1. Загрузка оригинала по `fileKey` из S3.
2. dHash (9×8 grayscale, 64-bit).
3. Дедуп в рамках того же listing → удаление `ListingPhoto`.
4. EXIF strip + auto-orient → 9 файлов:
   - размеры: 320 / 640 / 1920 (`thumb`/`card`/`full`),
   - форматы: AVIF / WebP / JPEG (mozjpeg).
5. Upload вариантов в S3 (`Cache-Control: public, max-age=31536000, immutable`).
6. Update `ListingPhoto.{url, thumbUrl, width, height, pHash, exifStripped}`.
7. Cross-listing совпадение pHash → запись в `ListingHistory`
   `action='POSSIBLE_DUPLICATE_PHOTO'` для трека E.
   Совпадение определяется как `hammingDistance(a, b) <= LISTING_PHOTO_DHASH_DUP_THRESHOLD`
   (default 4; точное совпадение — порог `0`).

## Pipeline `listing.expire`

Cron `0 * * * *` (раз в час), регистрируется через
`queue.upsertJobScheduler('listing-expire-hourly', { pattern })`.
Идемпотентно: `upsert` гарантирует одну запись планировщика в Redis
независимо от количества инстансов воркера.

Каждый job в чанках по 100 строк выбирает
`PUBLISHED && deletedAt IS NULL && publishedAt < now() - LISTING_EXPIRY_DAYS d`,
переводит в `EXPIRED` через `updateMany` и пишет
`ListingHistory(action='EXPIRED', actorId=null, actorRole='SYSTEM-like null')`
**в той же транзакции** — гарантия консистентности audit-log.

## Inline-режим

При `WORKER_INLINE=1` (по умолчанию `1` в dev) `apps/api` поднимает
`createListingImageWorker` и `startListingExpireRuntime` через
`InlineWorkerHost`, чтобы не нужно было держать второй процесс
в dev/CI/e2e. В prod флаг выключен — воркер живёт в отдельном
контейнере `apps/worker` для изоляции ресурсов и независимого
масштабирования.

## Web Push (VAPID)

Очередь `notifications.push`. Провайдер `src/services/providers/webpush.ts`
шифрует payload по RFC 8291 и подписывает VAPID-JWT (RFC 8292) библиотекой
`web-push`. SW (`apps/web/public/sw.js`) получает JSON `{title, body, url}`;
на 404/410 от push-сервиса device удаляется из БД.

| Переменная | Default | Назначение |
| ---------- | ------- | ---------- |
| `VAPID_PUBLIC_KEY` | — | base64url публичный ключ (65 байт); API отдаёт его клиенту |
| `VAPID_PRIVATE_KEY` | — | base64url приватный ключ (32 байта); только worker |
| `VAPID_SUBJECT` | `mailto:avto05@3k.su` | контакт в VAPID-JWT: `mailto:` или `https:` |
| `WEB_PUSH_VAPID_PUBLIC` / `WEB_PUSH_VAPID_PRIVATE` | — | legacy-алиасы (канонические `VAPID_*` приоритетнее) |

Ключи генерируются один раз на сервис:

```bash
pnpm --filter @avto05/worker exec web-push generate-vapid-keys
```

Пустая пара ключей = канал выключен (dev/CI): push jobs не падают, в лог
пишется warning. Смена ключей инвалидирует существующие подписки — браузеры
получат ошибку от push-сервиса, пользователям нужно подписаться заново.

## MinIO в production — внимание

Текущая `infra/compose/dev.yml` ставит на bucket **anonymous read** и
позволяет global CORS — это допустимо **только для dev**. В prod:

- публичная отдача фото — только через CDN (S3-origin закрыт);
- CORS — через `PutBucketCors` (Terraform/IaC), не через
  `MINIO_API_CORS_ALLOW_ORIGIN`;
- bucket policy — read-only только для CDN-сервисного principal.

## Health

`GET :WORKER_PORT/health` — всегда 200, для liveness.
`GET :WORKER_PORT/ready` — 200 если БД и Redis доступны, 503 иначе.

## ENV

| Переменная                  | Default                              |
| --------------------------- | ------------------------------------ |
| `NODE_ENV`                  | `development`                        |
| `LOG_LEVEL`                 | `info`                               |
| `WORKER_PORT`               | `4100`                               |
| `WORKER_HOST`               | `0.0.0.0`                            |
| `WORKER_CONCURRENCY`        | `4`                                  |
| `DATABASE_URL`              | (required)                           |
| `REDIS_URL`                 | `redis://localhost:6379`             |
| `S3_ENDPOINT`               | `http://localhost:9000`              |
| `S3_REGION`                 | `us-east-1`                          |
| `S3_ACCESS_KEY`             | `avto05minio`                        |
| `S3_SECRET_KEY`             | `avto05minio-secret`                 |
| `S3_BUCKET`                 | `avto05-media`                       |
| `S3_FORCE_PATH_STYLE`       | `true`                               |
| `S3_PUBLIC_BASE_URL`        | _optional_ (override для CDN)        |
| `IMAGE_VARIANT_QUALITY_AVIF`| `55`                                 |
| `IMAGE_VARIANT_QUALITY_WEBP`| `78`                                 |
| `IMAGE_VARIANT_QUALITY_JPEG`| `82`                                 |
| `LISTING_PHOTO_DHASH_DUP_THRESHOLD` | `4` (hamming, 0..64)         |
| `LISTING_EXPIRY_DAYS`       | `60`                                 |
| `VAPID_PUBLIC_KEY`          | _optional_ (см. Web Push)            |
| `VAPID_PRIVATE_KEY`         | _optional_ (см. Web Push)            |
| `VAPID_SUBJECT`             | `mailto:avto05@3k.su`               |
| `WEB_PUSH_VAPID_PUBLIC` / `WEB_PUSH_VAPID_PRIVATE` | legacy-алиасы |
| `UNISENDER_API_KEY` / `TELEGRAM_BOT_TOKEN` / `GREEN_API_*` / `SMTP_*` | см. `../../.env.example` |

## Тесты

```bash
pnpm --filter @avto05/worker test
```

Покрыто: dHash (формат, стабильность, hamming distance),
`runExpireBatch` (cutoff filter, no-op, chunking ≥250 строк),
Web Push провайдер (VAPID-конфиг, payload, 404/410 → SubscriptionGoneError),
push processor (удаление протухших device, disabled-режим без ключей),
контракт VAPID env (канонические + legacy имена).
Image pipeline тестируется руками через dev-окружение (sharp нативный,
дорого тестировать в CI).
