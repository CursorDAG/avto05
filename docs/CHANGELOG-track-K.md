# CHANGELOG — Track K (Anti-fraud)

## 2026-05-01 — K1..K5

### Новые модели Prisma (миграция 0005_antifraud)

- `BlacklistEntry(id, type, value, reason, addedById, createdAt, expiresAt?)` — unique `(type, value)`.
- `DeviceFingerprint(id, userId, hash, firstSeenAt, lastSeenAt, ipFirst, ipLast)` — unique `(userId, hash)`, индекс по `hash`.
- `FraudReport(id, type, severity, payload, listingId?, userId?, status, createdAt, resolvedAt?)`.
- `ListingScore(id, listingId @unique, score, signals, updatedAt)`.

Новые enums: `BlacklistType`, `FraudReportType`, `FraudReportSeverity`, `FraudReportStatus`.

FK на `User` / `Listing` намеренно не объявлены через `@relation` (контракт «не трогать существующие модели»). Целостность ссылок — на уровне приложения.

### API эндпоинты (роли MODERATOR | ADMIN | SUPERADMIN)

- `GET /v1/admin/blacklist?type=&search=&cursor=&limit=`
- `POST /v1/admin/blacklist` `{ type, value, reason, expiresAt? }`
- `DELETE /v1/admin/blacklist/:id`
- `GET /v1/admin/fraud-reports?status=&type=&cursor=&limit=`
- `POST /v1/admin/fraud-reports/:id/resolve` `{ status: RESOLVED|DISMISSED, note? }`

Все DTO — Zod из `packages/validators/src/antifraud.ts`.

### Очереди BullMQ (без двоеточий в jobId — см. AGENT_GUIDE 17a)

- `antifraud-phash` — pHash перепроверка фото. JobId `phash-<photoId>`. Триггер: эмит из `apps/worker/src/processors/listing-image.processor.ts` после обработки фото.
- `antifraud-text` — SimHash дедупа описания. JobId `text-<listingId>`. Триггер: `EventEmitter2 'listing.submitted'` → `AntifraudEventListener`.
- `antifraud-scoring` — scoring 0..100 при сабмите. JobId `scoring-<listingId>`. Триггер: тот же `'listing.submitted'`.

### Алгоритмы

- **pHash**: переиспользуем существующий `dHash` из `apps/worker/src/services/dhash.ts` (8×8 grayscale, hex 16). Сравнение по Hamming, отдельный порог `PHASH_DUPLICATE_THRESHOLD` (default 8) — мягче встроенного `LISTING_PHOTO_DHASH_DUP_THRESHOLD=4`.
- **SimHash**: 64-битный SimHash на биграммах (FNV-1a-64), длина hex 16. Реализация — `apps/api/src/modules/antifraud/simhash.ts` (продублирована в worker под `processors/antifraud/simhash.ts`).
- **Scoring**: чистая функция `scoreListing(signals)` в `scoring.ts` (продублирована в worker), веса:
  | Сигнал                    | Вес |
  |---------------------------|-----|
  | NEW_USER_UNDER_24H        | 15  |
  | DUPLICATE_PHOTO           | 35  |
  | DUPLICATE_TEXT            | 25  |
  | BLACKLIST_HIT (любой)     | 50  |
  | MULTI_ACCOUNT_FP          | 30  |
  | CONTACT_SHARED_HISTORY ≥3 | 10  |

  Cap = 100. Score > `FRAUD_SCORE_THRESHOLD` (default 60) → `Listing.status = NEEDS_HUMAN` (если был `SUBMITTED` или `AUTO_APPROVED`) + `FraudReport(HIGH_SCORE)`.

### Device fingerprint

- Заголовок `X-Device-Fingerprint`. `DeviceFingerprintInterceptor` — глобальный `APP_INTERCEPTOR`, регистрируется в `AntifraudModule`. Upsert по `(userId, hash)`, лог маскирует FP до первых 6 символов.
- Несколько userId с одним `hash` → `FraudReport(MULTI_ACCOUNT)`.

### Шина событий

- `apps/api/src/modules/listings/listings.service.ts` — `// [track-K]` блок: после успешного `submit()` эмитит `EventEmitter2 'listing.submitted'`. Минимальная правка (1 import + 1 dep + 1 emit).
- `apps/worker/src/processors/listing-image.processor.ts` — `// [track-K]` блок: после `listingPhoto.update` энквьюит `antifraud-phash` job.

### UI (admin)

- `apps/admin/src/app/(protected)/blacklist/page.tsx` — CRUD блэклиста.
- `apps/admin/src/app/(protected)/fraud/page.tsx` — очередь FraudReport с фильтром по статусу + resolve / dismiss.
- `apps/admin/src/components/layout/Sidebar.tsx` — пункты «Блэклист» (`ShieldOff`), «Жалобы антифрода» (`ShieldAlert`).

### Файлы

```
packages/db/prisma/schema.prisma                                       [+block в конце]
packages/db/prisma/migrations/0005_antifraud/migration.sql             [new]
packages/db/src/runtime.cjs                                            [+4 enum exports]
packages/validators/src/antifraud.ts                                   [new]
packages/validators/src/index.ts                                       [+block // [track-K]]

apps/api/src/app.module.ts                                             [+block // [track-K]]
apps/api/src/config/env.ts                                             [+block // [track-K]]
apps/api/src/modules/antifraud/antifraud.module.ts                     [new]
apps/api/src/modules/antifraud/antifraud-queue.module.ts               [new]
apps/api/src/modules/antifraud/antifraud-event.listener.ts             [new]
apps/api/src/modules/antifraud/antifraud.events.ts                     [new]
apps/api/src/modules/antifraud/blacklist.service.ts                    [new]
apps/api/src/modules/antifraud/device-fingerprint.service.ts           [new]
apps/api/src/modules/antifraud/device-fingerprint.interceptor.ts       [new]
apps/api/src/modules/antifraud/fraud-report.service.ts                 [new]
apps/api/src/modules/antifraud/scoring.ts                              [new]
apps/api/src/modules/antifraud/simhash.ts                              [new]
apps/api/src/modules/antifraud/masking.ts                              [new]
apps/api/src/modules/antifraud/__tests__/scoring.spec.ts               [new]
apps/api/src/modules/antifraud/__tests__/simhash.spec.ts               [new]
apps/api/src/modules/antifraud/__tests__/phash.spec.ts                 [new]
apps/api/src/modules/admin/blacklist/admin-blacklist.module.ts         [new]
apps/api/src/modules/admin/blacklist/admin-blacklist.controller.ts     [new]
apps/api/src/modules/admin/blacklist/admin-blacklist.service.ts        [new]
apps/api/src/modules/admin/fraud-reports/admin-fraud-reports.module.ts [new]
apps/api/src/modules/admin/fraud-reports/admin-fraud-reports.controller.ts [new]
apps/api/src/modules/admin/fraud-reports/admin-fraud-reports.service.ts [new]
apps/api/src/modules/listings/listings.service.ts                      [+block // [track-K]: EventEmitter2 emit]
apps/api/test/integration/antifraud-bootstrap.spec.ts                  [new]

apps/worker/src/main.ts                                                [+block // [track-K]]
apps/worker/src/processors/listing-image.processor.ts                  [+block // [track-K]: phash enqueue]
apps/worker/src/processors/antifraud/index.ts                          [new]
apps/worker/src/processors/antifraud/config.ts                         [new]
apps/worker/src/processors/antifraud/phash.processor.ts                [new]
apps/worker/src/processors/antifraud/text.processor.ts                 [new]
apps/worker/src/processors/antifraud/scoring.processor.ts              [new]
apps/worker/src/processors/antifraud/simhash.ts                        [new]
apps/worker/src/processors/antifraud/scoring.ts                        [new]

apps/admin/src/app/(protected)/blacklist/page.tsx                      [new]
apps/admin/src/app/(protected)/fraud/page.tsx                          [new]
apps/admin/src/components/layout/Sidebar.tsx                           [+block // [track-K]]

.env.example                                                           [+block ---- [track-K] Anti-fraud ----]
docs/CHANGELOG-track-K.md                                              [new]
HANDOVER-track-K.md                                                    [new]
```
