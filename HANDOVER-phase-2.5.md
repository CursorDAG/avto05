# HANDOVER — Phase 2.5 (foundation hot-fix)

**Дата окончания:** 2026-05-01
**Предшественник:** Phase 2 (треки A/B/C/D/E/F/G/H/I/J/K)
**Следующая:** Phase 3 (см. `docs/ROADMAP.md`)

Phase 2.5 — изолированный hot-fix-слой между Phase 2 и Phase 3. Задача:
закрыть 7 cross-cutting долгов, накопившихся в Phase 2, и обеспечить
чистый старт Phase 3 без накопленных обходов/заглушек.

## Статус всех 7 долгов

| # | Название | Статус | Deviations |
|---|----------|--------|------------|
| 1 | AdminConfig (key-value runtime store) | ✅ Закрыт | Worker остаётся на ENV — pub/sub инвалидации в Phase 3 |
| 2 | Admin ↔ API JWT мост | ✅ Закрыт | Упрощённая схема (tokens в admin-session cookie, без отдельного `ADMIN_BRIDGE_SECRET`) |
| 3 | Унификация шины notifications | ✅ Закрыт | — |
| 4 | EmailEvent / TABLES_TO_TRUNCATE | ✅ Закрыт | Расширенный TABLES_TO_TRUNCATE до минимального корневого набора; раскрылся pending #4b (зона A) |
| 5 | listing.promotion-changed handler | ✅ Закрыт | Pure-заглушка без npm-зависимости `meilisearch`; реальное индексирование в Phase 3 трек D |
| 6 | Message.flaggedPii | ✅ Закрыт | — |
| 7 | User.rating / reviewsCount rename | ✅ Закрыт (WONTFIX) | Оставлены `rating`/`reviewsCount` — спека и схема согласованы, rename дал бы только косметику |

### Что сделано (коротко)

**#1 AdminConfig:** миграция `0007_admin_config`, модель `AdminConfig`,
`AdminConfigService` с 60s in-process cache, контроллер `GET/PATCH /v1/admin/config`,
аудит через `AdminAction`. Реинтеграция в `ReviewsConfigService.requireApproval()`.
Админ-UI `/config` с таблицей ключей и per-row PATCH-формой. 6 сидированных ключей.

**#2 JWT bridge:** `AdminSession` расширена полями `accessToken`,
`refreshToken`, `accessTokenExpiresAt`. Новый `apps/admin/src/lib/api-client.ts`
с `apiFetch` (Bearer-инъекция, proactive refresh за 30s до истечения,
retry-on-401, in-memory mutex `refreshInflight`, `redirect('/login')` на провал).
Все 5 защищённых страниц мигрированы на `apiFetch`.

**#3 Notifications unification:** три канала → один. Discriminated union
`NotificationDomainEvent` в `@avto05/validators`. Единый EventEmitter2 канал
`notification.event` с подписчиком `NotificationsListener`. Pure-маппинги →
`apps/api/src/modules/notifications/mappers.ts`. Удалены `legacy-adapters.ts`,
`conversations.events.ts`, BullMQ-очереди `notification.new-review` /
`notification.outbound`, методы `emitPaymentSuccess`/`emitPaymentFailed` /
`emitNewReviewNotification`. Track-маркеры сняты из shared-файлов.

**#4 EmailEvent:** удалена ссылка на несуществующую таблицу в
`TABLES_TO_TRUNCATE`. Список расширен до минимального корневого набора
(`BlacklistEntry`, `DeviceFingerprint`, `FraudReport`, `ListingScore`,
`Tariff`, `User`) — всё остальное каскадится через FK. `resetDb()` в
integration-тестах теперь работает корректно.

**#5 search-reindex:** `apps/worker/src/processors/search-reindex.processor.ts`
— stub-handler без `meilisearch`-dep. Подписан на BullMQ
`listing.promotion-changed`. Идемпотентен, три ветки покрыты unit-тестами.
TODO Phase 3 трек D указан в коде.

**#6 Message.flaggedPii:** миграция `0006_message_flagged_pii` с бэкфилом
(`UPDATE Message SET flaggedPii=true WHERE systemType='CONTACT_SHARED'`).
`ConversationsService.sendMessage` пишет `flaggedPii: piiHit` напрямую.
`systemType` освобождён под будущие system-типы.

**#7 User.rating/reviewsCount WONTFIX:** `docs/DATABASE.md` и `docs/API.md`
уже используют `rating`/`reviewsCount` — спека и схема согласованы.
Переименование дало бы только косметику и риск багов в публичном DTO,
`computeSellerBadges`, web-карточках продавца. CC-I-1 помечен как WONTFIX
в `HANDOVER-track-I.md`.

## Drive-by фиксы (обнаружены при runtime smoke)

- **`apps/api/src/main.ts` init order (#2 smoke):** bootstrap падал в
  `FST_ERR_CTP_ALREADY_PRESENT`. Перенёс `await app.init()` ПЕРЕД
  `registerWebhookRawBody` (та же последовательность, что в test-app.ts).
  **Побочный эффект:** возможная починка parser-регрессии для
  `email-change`/`verification-smoke` в #4b — нужно проверить в следующем
  прогоне integration.

- **`apps/admin/.env` localhost → 127.0.0.1 (#2 smoke):** Node 22 на
  Windows резолвит `localhost` в IPv6 первым; NestJS на `0.0.0.0` (IPv4)
  получал `ECONNREFUSED`. В prod неактуально.

- **`apps/admin/src/app/api/auth/login/route.ts` схема ответа (#2 smoke):**
  API `LoginResponse` плоский (`TokenPair.extend({user})`), а admin парсер
  ожидал nested `tokens.*` и падал в 502. Схема выровнена; `captchaToken:
  'admin-app'` добавлен в запрос (в dev skips, в prod нужна капча в форме).

- **`apps/admin/src/app/api/auth/logout/route.ts` (#2):** теперь зовёт
  upstream `POST /v1/auth/logout` с Bearer + refreshToken для инвалидации
  token-chain на сервере.

- **`apps/worker/src/processors/billing/payment-applied.processor.ts:114`
  jobId (pre-#1):** `promo:${id}:${date}` → `promo-${id}-${date|null}`.
  BullMQ запрещает `:` в jobId.

- **Финальный smoke #3 — пять `:` в jobId по всей шине:** при
  end-to-end runtime-проверке `notification.event` (POST review →
  NotificationsListener → producer.publish) первый POST вернул 201, но
  api-лог показал `ERROR: Custom Id cannot contain :`. Тот же класс,
  что фиксили в payment-applied (jobId с двоеточиями), но в нескольких
  других местах остались. Под phase-2.5 #3 единый канал обнажил эти
  баги — раньше они спали в раздельных очередях. Зачищены пять веток:
  `notification-queues.module.ts` (buildEventJobId — `notif:` → `notif-`),
  `mappers.ts` (4 dedupeKey: `chat:msg`, `review:new`, `billing:success`,
  `billing:failed` → `chat-msg`, `review-new`, `billing-success`,
  `billing-failed`), `events.processor.ts` (baseId + 4 канальных
  jobId: `email:`, `wa:`, `push:`, `tg:` → дефисы), и попутно
  `review-queue.service.ts`, `avatar.service.ts`, `mx-check.service.ts`,
  `photos.service.ts` — все pre-existing на грани BullMQ-валидации.
  После фикса повторный smoke: producer→listener→mapper→producer.publish→
  events.processor→Notification record (две `NEW_REVIEW` записи в БД,
  job `notif-NEW_REVIEW-...-review-new-...` без двоеточий). Детали в
  `docs/CHANGELOG-phase-2.5.md`.

## Pending — зона Phase 3

### #4b — трек A (зона A), заведено при снятии EmailEvent блокера

5 integration-spec'ов в `apps/api/test/integration/` падают после снятия
#4 EmailEvent-блокера. Это НЕ регрессия от Phase 2.5, но и НЕ починено —
треки A/B в Phase 2 были «незрелые», баги маскировались неработающим
`resetDb()`.

| Файл | Симптом | Гипотеза |
|------|---------|----------|
| `email-change.spec.ts` | POST `/v1/me/email/change` 422 на валидном JSON body | Zod-пайп не получает body (возможно: JSON-парсер не глобален для этого роута) |
| `verification-smoke.spec.ts` | то же — авторизованные POST с JSON не доходят | та же гипотеза |
| `password-reset.spec.ts` | после `/auth/password/forgot` письмо `password-reset` не приходит в TestMailbox | template resolver или очередь |
| `login-rate-limit.spec.ts` | после 5 failed login 6-й не возвращает 429 | throttler cache не сбрасывается между run'ами ИЛИ инкремент не работает |
| `register-full-cycle.spec.ts` | один из 3-х subtests падает | вероятно refresh rotation + reuse detection |

**Приоритет:** высокий для Phase 3 трек A (auth hardening).
**Проверка:** возможно, drive-by `await app.init()` в #2 частично починил
body-parser — перезапустить integration в Phase 3 ПЕРЕД глубокой
диагностикой.

### AdminConfig → worker pub/sub

Сейчас worker для антифрод-порогов (`PHASH_DUPLICATE_THRESHOLD`,
`FRAUD_TEXT_SIMHASH_THRESHOLD`, `FRAUD_SCORE_THRESHOLD`,
`FRAUD_NEW_USER_HOURS`) остаётся на ENV. Изменение через admin-UI на api
требует рестарта worker'а. В Phase 3 — Redis Pub/Sub или BullMQ
delayed-event канал `admin-config:invalidated` между api и worker.

**Приоритет:** средний. До Phase 3 модерация порогов в worker'е
требует ручного рестарта.

### pHash → DCT (если dHash false-negatives в проде)

Текущий `dhash` в `apps/worker/src/dhash.ts` — dHash 64-bit. Трек K
использовал его как placeholder. Если в продакшене обнаружатся
false-negatives на визуально похожих фото с разными аспектами
кропа/ресайза — перейти на DCT-pHash (например, `sharp` + ручная DCT
или `phash-im` с C-бэкендом).

**Приоритет:** низкий (чистая оптимизация false-negatives).

### Meilisearch — реальная индексация (трек D Phase 3)

`search-reindex.processor.ts` — stub (лог + ack). Для трека D Phase 3
нужно:
1. Добавить `meilisearch` dep в `apps/worker`;
2. `MeiliClient` в `NotificationQueuesModule`-стиле (di-friendly);
3. Одноразовый migration-script для создания индекса `listings` с
   ranking-rules: `promotionType desc`, `createdAt desc`, BM25 по title+desc;
4. Заменить `log.info('TODO ...')` на `MeiliClient.index('listings').updateDocuments(...)`;
5. Добавить bootstrap-тест: создать листинг → webhook оплата → reindex
   job отработал → документ виден в Meili.

**Приоритет:** высокий для трека D Phase 3.

## Готовность к Phase 3

🟢 **ЗЕЛЁНАЯ** (условия выполнены):

1. Все 7 foundation-долгов закрыты или явно WONTFIX-документированы.
2. Статические гейты (typecheck/lint/unit-test) — зелёные для всех
   активных пакетов: api, worker, web, admin, validators, bot-telegram.
3. Миграции 0001..0007 применяются на пустую БД без ошибок, `pnpm seed:dev`
   поднимает консистентное состояние (catalog + tariffs + 6 admin-config
   keys + moderation config + 3 demo users).
4. Runtime smoke — критические user flows (login, admin CRUD, config
   toggle, уведомления через единый канал) проходят без 401/500.

🟡 **Жёлтые точки** (допустимо для старта Phase 3, но работать на ранних
спринтах):

- **#4b трек A**: 5 integration specs падают, зона A. Phase 3 трек A
  должен начать с перезапуска этих тестов (возможно, уже починены
  drive-by в #2 main.ts init-order).
- **Worker AdminConfig**: порог изменения без рестарта — не критично,
  но некрасиво.

🔴 **Красных блокеров нет.**

## Ссылки

- `docs/CHANGELOG-phase-2.5.md` — детальный changelog по каждому долгу
- `HANDOVER-track-G.md` / `HANDOVER-track-H.md` / `HANDOVER-track-I.md` /
  `HANDOVER-track-J.md` — шапки с пометкой `[phase-2.5 #3] REMOVED`
- `docs/ROADMAP.md` — Phase 2 и 2.5 отмечены как ✅ завершены
- `docs/AGENT_GUIDE.md` — раздел 17b "Уроки Phase 2.5"
