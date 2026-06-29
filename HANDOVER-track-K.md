# HANDOVER — Track K (Anti-fraud)

**Дата:** 2026-05-01
**Статус:** код готов; миграция 0005_antifraud добавлена; зона трека K сделана полностью.

## Новые модели Prisma

| Модель              | Уникальность       | Индексы                                       |
| ------------------- | ------------------ | --------------------------------------------- |
| `BlacklistEntry`    | `(type, value)`    | `(type, expiresAt)`, `(addedById, createdAt)` |
| `DeviceFingerprint` | `(userId, hash)`   | `hash`, `(userId, lastSeenAt)`                |
| `FraudReport`       | —                  | `(status, createdAt)`, `(type, status)`, `listingId`, `userId` |
| `ListingScore`      | `listingId`        | `score`                                       |

Новые enums: `BlacklistType` (PHONE\|EMAIL\|IP), `FraudReportType` (PHOTO_DUPLICATE\|TEXT_DUPLICATE\|MULTI_ACCOUNT\|BLACKLIST_HIT\|HIGH_SCORE), `FraudReportSeverity` (LOW\|MEDIUM\|HIGH\|CRITICAL), `FraudReportStatus` (OPEN\|IN_REVIEW\|RESOLVED\|DISMISSED).

## Новые ENV

| ENV                            | Default | Описание                                                                            |
| ------------------------------ | ------- | ----------------------------------------------------------------------------------- |
| `PHASH_DUPLICATE_THRESHOLD`    | `8`     | Hamming-порог для FraudReport(PHOTO_DUPLICATE).                                     |
| `PHASH_SCAN_LIMIT`             | `5000`  | Сколько фото сканируется на каждый новый pHash.                                     |
| `FRAUD_TEXT_SIMHASH_THRESHOLD` | `8`     | Hamming-порог SimHash описания для FraudReport(TEXT_DUPLICATE).                     |
| `FRAUD_TEXT_MIN_LENGTH`        | `80`    | Минимальная длина описания (симв.) для индексации SimHash; короче — пропускаем.    |
| `FRAUD_TEXT_SCAN_LIMIT`        | `5000`  | Сколько листингов сравнивается на каждый новый SimHash.                             |
| `FRAUD_SCORE_THRESHOLD`        | `60`    | Score 0..100; > THRESHOLD → `Listing.status = NEEDS_HUMAN` + `FraudReport(HIGH_SCORE)`. |
| `FRAUD_NEW_USER_HOURS`         | `24`    | Окно «новый пользователь» для сигнала NEW_USER_UNDER_24H.                           |

ENV-переменные продублированы в `apps/api/src/config/env.ts` (для валидации при старте API) и в `apps/worker/src/processors/antifraud/config.ts` (для воркер-runtime).

## Контракт hooks (для других треков)

### Из API → антифрод

- **EventEmitter2 событие `'listing.submitted'`** — эмитится из `apps/api/src/modules/listings/listings.service.ts` после успешного `submit()`. Payload `{ listingId, authorId }`. Слушатель `AntifraudEventListener` энквьюит две job'ы: `antifraud-text` и `antifraud-scoring`.
  
  *Если другой трек уже эмитит `'listing.submitted'`* — мой listener сработает дважды только если события строго идентичны (BullMQ дедуп через `jobId = scoring-<listingId>` / `text-<listingId>`). Идемпотентно.

### Из worker → антифрод

- **BullMQ enqueue в `antifraud-phash`** — из `apps/worker/src/processors/listing-image.processor.ts` после `listingPhoto.update`. JobId `phash-<photoId>`.

### Очереди (имена дословно)

- `antifraud-phash`
- `antifraud-text`
- `antifraud-scoring`

Все имена экспортируются из `@avto05/validators` как `ANTIFRAUD_QUEUES = { phash, text, scoring }`.

JobId-формат — без двоеточий (см. AGENT_GUIDE 17a / HANDOVER-track-J).

## Формат FraudReport

```ts
{
  id: cuid2,
  type: 'PHOTO_DUPLICATE' | 'TEXT_DUPLICATE' | 'MULTI_ACCOUNT' | 'BLACKLIST_HIT' | 'HIGH_SCORE',
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  payload: {                          // дополнительно везде есть dedupeKey для идемпотентности
    dedupeKey: string,
    // PHOTO_DUPLICATE: photoId, listingId, pHash, threshold, matches[]
    // TEXT_DUPLICATE:  listingId, authorId, simhash, threshold, matches[]
    // MULTI_ACCOUNT:   fingerprintHash, otherUserIds[]
    // BLACKLIST_HIT:   kinds: ['IP'|'EMAIL'|'PHONE'][]
    // HIGH_SCORE:      score, threshold, signals: ScoringSignal[]
    resolution?: { status: 'RESOLVED'|'DISMISSED', note: string|null, by: userId, at: ISO },
  },
  listingId?: string,
  userId?: string,
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED',
  createdAt: ISO,
  resolvedAt?: ISO,
}
```

## Точки интеграции (что я не делал — pending у других треков)

### Pending: admin-сессия → API JWT мост (зона A/E)

UI трека K (`/blacklist`, `/fraud`) рендерится корректно, но fetch-запросы в API уходят без `Authorization`-заголовка → 401. Это **существующий cross-cutting блокер**, общий для треков I и J (см. `HANDOVER-track-I.md` deviation #3, `HANDOVER-track-J.md`). Активируется автоматически после починки моста.

### Pending: TABLES_TO_TRUNCATE в test-app.ts (зона A)

Existing test-helper `apps/api/test/integration/lib/test-app.ts` содержит `TABLES_TO_TRUNCATE` со ссылкой на несуществующую таблицу `EmailEvent` (известный сломанный helper, см. `HANDOVER-track-J.md`). Мой integration-тест `antifraud-bootstrap.spec.ts` НЕ вызывает `resetDb()` — поэтому он не задевает этот блокер.

### Pending: контроллер listings/photos не пробрасывает FP в payload scoring job'а

`AntifraudScoringJob.fingerprint` оставлено опциональным. Сейчас scoring-процессор сам собирает все FP-хэши автора из `DeviceFingerprint` и проверяет пересечение с другими юзерами. Этого достаточно для детекта мульти-аккаунтов: FP всё равно сохраняется при любом аутентифицированном запросе через `DeviceFingerprintInterceptor`. Если в будущем понадобится score-сигнал «текущий запрос пришёл с FP, который ещё не был у юзера в DB» — добавить плюмбинг controller → service → emit (это чужие зоны).

## Технические решения

1. **Не трогаем User/Listing.** Соответственно, у новых моделей нет `@relation` к ним; FK не объявлены и в SQL миграции. Целостность ссылок — на уровне приложения. Удаление User/Listing оставит сиротские строки в `BlacklistEntry.addedById`, `DeviceFingerprint.userId`, `FraudReport.listingId|userId`, `ListingScore.listingId` — это приемлемо: записи могут быть удалены вручную при необходимости.
2. **Существующий dHash переиспользован.** В worker уже есть `services/dhash.ts` (8×8 difference hash) и поле `ListingPhoto.pHash`. Мы не пересчитываем хеш заново, а используем то, что записал `listing-image.processor`. Свой порог `PHASH_DUPLICATE_THRESHOLD` (8) мягче встроенного `LISTING_PHOTO_DHASH_DUP_THRESHOLD` (4) — последний используется для дедупа в рамках одного объявления (drop'ает полные дубликаты), наш — для кросс-объявлений.
3. **SimHash на биграммах.** FNV-1a-64, биграммы (для устойчивости к перестановкам слов). Hex-длина 16. Реализация чистая, тестируемая, без внешних зависимостей. blockhash-core / DCT-perceptual оставлены за бортом — для текста нужен контентный hash, не визуальный; для фото dHash уже работает и стабилен.
4. **Идемпотентность FraudReport.** Каждый отчёт несёт `payload.dedupeKey` (формат `<kind>:<entityId>` или `<kind>:<userId>:<hash16>`). Перед `prisma.fraudReport.create()` — `findFirst` по `payload.path = ['dedupeKey']` среди статусов OPEN/IN_REVIEW. Если процессор перезапускается — отчёт не удваивается.
5. **Маскирование PII в логах.** `apps/api/src/modules/antifraud/masking.ts`: phone (`12****99`), email (`us***@domain`), IP (`A.B.*.*`), FP-hash (`abc123…01`). Используется в `AdminBlacklistService` логе создания/удаления, в `DeviceFingerprintService.track()`. Отчёты в БД содержат полные значения (нужны для модератора), но stdout — нет.
6. **Score cap = 100.** Сумма весов может превысить 100 (например 15+35+25+50+30 = 155). Cap'аем до 100 — UI рассчитывает на диапазон 0..100.

## Гейты (DoD)

См. `docs/CHANGELOG-track-K.md` для списка файлов.

```bash
docker compose -f infra/compose/dev.yml --env-file .env up -d
pnpm --filter @avto05/db migrate:dev --name antifraud
pnpm --filter @avto05/validators typecheck
pnpm --filter @avto05/api typecheck && pnpm --filter @avto05/api lint && pnpm --filter @avto05/api test
pnpm --filter @avto05/worker typecheck && pnpm --filter @avto05/worker lint && pnpm --filter @avto05/worker test
pnpm --filter @avto05/admin typecheck
pnpm --filter @avto05/api test:integration -- antifraud-bootstrap
```

POSTGRES_PORT=5433 на dev-машине пользователя.

## Что должен сделать следующий агент

- Когда трек E починит admin-session → API JWT bridge — UI блэклиста и FraudReport начнёт работать через REST без правок (контроллеры готовы, роли расставлены).
- При желании — оптимизация SQL-сканов pHash/SimHash через GIN-функциональный индекс по подстрокам hex (текущий `take: 5000` достаточен для MVP).
- Опционально: подписка на `notifications.events` (трек H) для модераторских пушей при `severity: HIGH` или `CRITICAL` — сейчас не реализовано (не блокер).
