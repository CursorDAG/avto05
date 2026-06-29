# AGENT_GUIDE.md — справочник для агентов-исполнителей

Этот документ — операционка для будущего агента, которому поручают реализовать конкретный трек или подзадачу. Читается **после** `PROJECT.md`, `ARCHITECTURE.md`, `ROADMAP.md`.

## 1. Перед стартом задачи

1. Найди свой трек в `docs/ROADMAP.md`. Если задача не привязана к треку — уточни у пользователя.
2. Прочитай контракты по теме: `docs/API.md`, `docs/DATABASE.md`, `docs/DESIGN_SYSTEM.md`.
3. Проверь актуальное состояние кода: `git log -n 20`, `git status`, README трека.
4. Проверь open issues и draft PR-ы в области трека — возможно, кто-то уже начал.
5. Запусти `pnpm dev` и убедись, что окружение поднимается.

## 2. Договорённости по контрактам

- **Источник правды контрактов API** — `packages/validators` (Zod). OpenAPI и типы генерируются из Zod, не наоборот.
- **Источник правды БД** — `packages/db/prisma/schema.prisma`. Любое изменение — миграция.
- **Источник правды дизайна** — `docs/DESIGN_SYSTEM.md` + `packages/ui/tailwind.preset.ts`.
- **Изменение контракта** — отдельный PR с пометкой `[contract-change]`. В описании: что меняется, почему, кто из треков затронут, миграционный план.

## 3. Структура коммита и PR

- Сообщения коммитов: Conventional Commits (`feat(listings): ...`, `fix(auth): ...`).
- PR title: `[track-X] краткое описание`.
- В PR обязательно:
  - Чек-лист DoD (см. `CLAUDE.md` проекта)
  - Скриншоты для UI
  - Список новых ENV-переменных
  - Список новых зависимостей и обоснование

## 4. Работа с БД

- Миграция = `pnpm --filter db migrate:dev --name <name>`.
- Никогда не редактируй применённую миграцию — пиши новую.
- Локальный seed = `pnpm --filter db seed:dev`.
- Не используй сырой SQL без причины — Prisma queries через типизированный клиент.
- Транзакции — `prisma.$transaction(...)` для множественных мутаций.
- N+1 — проверяй через `prisma:query` лог в dev.

## 5. Работа с API

- Каждый эндпоинт — пара `controller` + `service`.
- DTO = Zod-схема из `packages/validators`. Никаких отдельных class-validator DTO.
- Ошибки — `throw new HttpException(...)` через хелперы `BadRequest`, `Forbidden`, `NotFound`, `Conflict`, `Validation`.
- Все эндпоинты задокументированы в Swagger автоматически — но ручные `@ApiOperation` summary желательны.
- Длинные операции (рассылки, обработка фото) — НЕ в http-handler, а через BullMQ.

## 6. Работа с фронтом

- **Серверные компоненты по умолчанию.** `'use client'` — только когда реально нужно (формы, интерактив).
- Данные на сервере: `fetch` или прямой вызов SDK с `cache` опциями.
- Клиентские мутации — TanStack Query + Zod-валидация.
- Формы — React Hook Form + Zod resolver.
- Обращение к UI-компонентам только из `packages/ui`. Если нужен новый — добавь в `packages/ui` со Storybook-сторизом.
- Никаких `arbitrary values` Tailwind. Только токены.

## 7. Работа с авторизацией

- Защищённые эндпоинты — декоратор `@Auth()` (NestJS guard).
- Роли — `@Roles(UserRole.MODERATOR, UserRole.ADMIN)`.
- Permissions — CASL ability в `request.ability`. Используй `ability.can('update', listing)` не в guard, а в service когда нужны object-level проверки.
- На фронте — компонент-хелпер `<Can I="update" a={listing}>...</Can>`.

## 8. Работа с медиа

- Загрузка — только через pre-signed URL flow.
- Никогда не пропускай файлы клиента через api-сервер (нет multipart upload через Nest).
- После подтверждения загрузки — событие в BullMQ для post-processing.
- В worker не используй ImageMagick — `sharp` (нативный).

## 9. Работа с очередями (BullMQ)

- Каждая очередь — отдельный worker module.
- Идемпотентность — обязательна. Job id = детерминированный hash payload.
- Retry: exponential backoff, max 5.
- Failed jobs хранятся 7 дней + алерт в Telegram при превышении порога.
- Не делай тяжёлые операции в одной job — дроби и chain-и (parent-child).

## 10. Работа с поиском

- Любое изменение `Listing.status = PUBLISHED` или его данных — событие, которое worker отлавливает и (re)индексирует в Meilisearch.
- При создании нового индексируемого поля — обнови `searchableAttributes` Meili и запусти reindex job через админку.
- Не делай прямых запросов в Meili из фронта — только через `/listings`.

## 11. Тестирование

- **Unit (Jest):** бизнес-логика сервисов, чистые функции, валидаторы.
- **Integration:** контроллеры с тестовой БД (в docker), отдельный CI job.
- **E2E (Playwright):** критичные user flow на web (регистрация, размещение, поиск, чат).
- **Snapshot:** только для стабильного UI, не злоупотреблять.
- Покрытие — измеряем, но без жёсткого порога. Цель — критичная логика покрыта.

## 12. Безопасность чек-лист (для каждого PR)

- [ ] Нет SQL injection (всё через Prisma/параметры)
- [ ] Нет XSS (никаких `dangerouslySetInnerHTML` без sanitize)
- [ ] Все секреты — в env, не в коде
- [ ] Rate limit для публичных эндпоинтов
- [ ] Авторизация на всех эндпоинтах кроме явно публичных (default deny)
- [ ] Object-level проверки (нельзя редактировать чужой Listing)
- [ ] Валидация входа — Zod
- [ ] Валидация выхода (исключение чувствительных полей через select/transform)
- [ ] Логи не содержат PII (телефоны/email — маскируем)

## 13. Production checklist (релиз фазы)

- [ ] Все миграции применяются на staging без ошибок
- [ ] Бэкап БД сделан и проверен
- [ ] Sentry релиз создан, sourcemaps загружены
- [ ] Smoke-тесты на staging пройдены
- [ ] Алерты в Grafana настроены
- [ ] Документация обновлена
- [ ] CHANGELOG обновлён
- [ ] План отката задокументирован

## 14. Когда ты застрял

1. Перечитай `docs/ARCHITECTURE.md` — возможно, есть готовый паттерн.
2. Поищи похожее в коде других треков.
3. Сформулируй вопрос пользователю в виде: «вижу X, хочу Y, рассматриваю A или B потому что Z, склоняюсь к A». Не общие «как мне сделать?».

## 15. Что НЕ делать

- Не добавлять зависимости без обоснования (особенно тяжёлые: lodash, moment, axios — есть нативные альтернативы).
- Не менять глобальные стили / токены без согласования.
- Не трогать `connections.md`, `infra/k8s`, prod-конфиги без явной задачи.
- Не пушить в main напрямую.
- Не отключать ESLint/TS правила в коде. Если правило мешает — обсуди.
- Не использовать `console.log` в коммитах. Логирование — через `logger` сервис.
- Не оставлять `TODO` без issue-ссылки.
- Не писать комментарии «что делает функция» — только «почему» в нетривиальных местах.

## 16. Полезные команды

```bash
# Запуск всего
pnpm dev

# Только api
pnpm --filter api dev

# Применить миграцию
pnpm --filter db migrate:dev --name add_review_table

# Reset БД и сидинг
pnpm --filter db reset

# Линт + типы
pnpm lint && pnpm typecheck

# Сторибук UI
pnpm --filter ui storybook

# E2E
pnpm --filter web test:e2e
```

## 17a. Уроки Фазы 1 — обязательно к учёту (zentriert: dev-стек)

Эти правила извлечены из реальных блокеров Фазы 1 (см. `HANDOVER.md`). Игнорирование = повтор тех же провалов.

### NestJS-apps (api, worker, любые новые)

- **Dev-скрипт фиксирован:**
  ```
  node --import @swc-node/register/esm-register --watch --env-file=../../.env src/main.ts
  ```
  Не использовать `tsx watch` — esbuild **не эмитит** `Reflect.metadata("design:paramtypes", ...)` даже с `emitDecoratorMetadata: true` (esbuild #257). Nest DI ломается на любом смешанном конструкторе (`@Inject(TOKEN)` + позиционный класс).
- `@swc-node/register` и `@swc/core` уже стоят в **корне workspace** как dev-deps. Дополнительно ставить не нужно.
- Production-сборка по-прежнему через `tsc -p tsconfig.json` в `dist/` — SWC только для dev.
- **Интеграционный тест бутстрапа AppModule обязателен** для каждого нового NestJS-app/модуля. Файл: `apps/<app>/test/integration/bootstrap.spec.ts`. Поднимает реальный Nest container через `Test.createTestingModule({ imports: [AppModule] }).compile()`. Юнит-тесты этого не ловят.

### Next.js-apps (web, admin, любые новые)

- **`next.config.mjs` обязан содержать** `webpack` хук с `extensionAlias`:
  ```js
  webpack(config) {
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
      '.cjs': ['.cts', '.cjs'],
    };
    return config;
  }
  ```
  Иначе webpack не найдёт ESM-импорты с `.js`-расширением из `transpilePackages`.
- Свой `apps/<app>/.env` создавать из `.env.example` — Next.js не подхватывает корневой `.env`.

### ESM-пакеты (`"type": "module"`)

- Любой конфиг-файл с CJS-синтаксисом (`module.exports`, `require`) обязан иметь расширение **`.cjs`**, иначе Node парсит его как ESM и падает на `require is not defined`. Это касается tailwind-preset, postcss-config и т.п.

### Инфра / запуск

- **Перед `pnpm dev`:** `docker compose -f infra/compose/dev.yml --env-file .env up -d`. Без Postgres/Redis/Minio API упадёт на старте.
- **POSTGRES_PORT=5433** на dev-машине пользователя (5432 занят сторонним контейнером `fatiha_postgres`). `DATABASE_URL` уже учитывает это — не переписывай.
- **`WORKER_INLINE=1`** в dev — worker-процессоры выполняются в API-процессе, отдельный `apps/worker` поднимается опционально.

### Где НЕ ставить `tsx`/SWC

- `packages/db` (seed, validate-catalog, import-catalog) продолжает использовать `tsx` — там нет декораторов, проблемы нет.

---

## 17b. Уроки Phase 2.5 — обязательно к учёту

Phase 2.5 закрыла 7 cross-cutting долгов и выявила правила, которые
сэкономят будущим трекам часы отладки.

### 17b.1. Уведомления — единый канал `notification.event` (канон)

Любой трек, желающий уведомить пользователя (e-mail / push / WhatsApp /
telegram), **обязан** эмитить in-process EventEmitter2 событие через
константу `NOTIFICATION_DOMAIN_EVENT` из `@avto05/validators`:

```ts
import { NOTIFICATION_DOMAIN_EVENT, type NotificationDomainEvent } from '@avto05/validators';

@Injectable()
class MyService {
  constructor(private readonly events: EventEmitter2) {}

  async onSomething(...) {
    const event: NotificationDomainEvent = {
      type: 'chat.message.created',  // строго один из вариантов union
      payload: { /* по схеме ChatMessageCreatedPayload и т.п. */ },
    };
    this.events.emit(NOTIFICATION_DOMAIN_EVENT, event);
  }
}
```

**Запрещено:**

- Создавать BullMQ-очередь для уведомлений своего домена
  (`notification.foo-bar`) — это нарушает контракт #3.
- Звать `NotificationProducer.publishTyped` напрямую из своего сервиса,
  если payload — это доменное событие. `publishTyped` оставлен только
  для случаев, когда `NotificationEvent` уже готов
  (`EMAIL_VERIFY`, `LISTING_APPROVED/REJECTED`).
- Подписываться на `chat.message.created` / `review.created` /
  `billing.payment-success` / `billing.payment-failed` напрямую —
  единственный подписчик `notification.event` живёт в
  `apps/api/src/modules/notifications/notifications.listener.ts`.

**Чтобы добавить новый тип события:**

1. Дополнить `NotificationDomainEvent` discriminated union в
   `packages/validators/src/notifications.ts` (новый `z.literal(...)` +
   payload schema).
2. Добавить mapper в `apps/api/src/modules/notifications/mappers.ts`.
3. Добавить case в exhaustive switch в `notifications.listener.ts`.
4. (Опционально) добавить `NotificationEventType` в enum
   `NotificationEventType`, если нужен новый тип в `NotificationEvent`.

### 17b.2. apiClient pattern для admin-приложения

Все обращения к API из защищённых страниц admin'а идут через
`apiFetch` из `apps/admin/src/lib/api-client.ts`. Это даёт:

- автоматическую инъекцию `Authorization: Bearer`;
- proactive refresh за 30s до истечения accessToken;
- retry-on-401 через upstream `/auth/refresh`;
- in-memory mutex от race на конкурентных RSC/server-actions;
- `redirect('/login')` при провале refresh.

**Запрещено:**

- Делать `fetch(NEXT_PUBLIC_API_URL + ...)` напрямую из admin
  server-component'а или server-action'а — потеряется Bearer и
  получите 401. Эта ошибка стоила нам один full re-login во время
  smoke (см. CHANGELOG-phase-2.5.md drive-by фиксы).
- Использовать `getServerSession()`-фантомы — `readSession()` из
  `apps/admin/src/lib/session.ts` уже умеет читать сессию, и
  `apiFetch` на ней основан.

### 17b.3. Init order для raw-body parser в NestJS+Fastify

Если регистрируете кастомный JSON-парсер (например, для capture
raw-body на webhook'ах HMAC), **обязательно** делайте это **после**
`await app.init()`, иначе при `app.listen()` Nest зарегистрирует свой
парсер и Fastify бросит `FST_ERR_CTP_ALREADY_PRESENT`.

Каноничный паттерн в `apps/api/src/main.ts`:

```ts
const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);
const fastifyInstance = app.getHttpAdapter().getInstance() as FastifyInstance;
await fastifyInstance.register(fastifyCookie, { secret: env.JWT_SECRET });

// КРИТИЧНО: init() ДО registerWebhookRawBody. Иначе bootstrap падает.
await app.init();
registerWebhookRawBody(fastifyInstance);

await fastifyInstance.register(fastifyCors, ...);
// ... остальные плагины ...
await app.listen(port, host);
```

Та же последовательность — в test-app.ts (там она была изначально
правильной, поэтому integration-тесты не ловили этот баг).

### 17b.4. Localhost vs IPv6 на Windows-хостах разработчиков

Node 20+ на Windows резолвит `localhost` через IPv6 (`::1`) первым.
NestJS, биндящийся на `0.0.0.0:N` (IPv4-only), для такого fetch'а
вернёт `ECONNREFUSED`.

**В dev `.env`-файлах** (`apps/admin/.env`, `apps/web/.env.local` и
т.п.) для server-side fetch'ей к API использовать `127.0.0.1`, а не
`localhost`. В prod-инфре с DNS / upstream неактуально.

### 17b.5. BullMQ jobId не должен содержать `:`

`:` — зарезервированный char в BullMQ под key-prefix. Использовать
дефисы. Шаблон: `${event}-${id}-${secondaryId|null}`.

**Это не теоретическая проблема.** В Phase 2.5 #2 нашли первый случай
(`promo:${id}:${date}` в `payment-applied.processor.ts`); финальный
smoke #3 раскрыл ещё пять (`notif:`, `chat:msg:`, `review:new:`,
`billing:success:`, `billing:failed:`, `email:`, `wa:`, `push:`,
`tg:`, `mx:`, `avatar-cleanup:`, `${id}:initial`, `review:${id}:${reason}`).
Все спали в раздельных очередях; единый канал `notification.event`
из #3 их обнажил.

Правило: при добавлении нового producer'а в любую BullMQ-очередь
сразу формировать jobId дефисами. Lint-rule на это не настроена —
ловится только runtime-логом `Custom Id cannot contain :`.

### 17b.6. Tests vs production bootstrap

Если тесты строятся через свой test-app.ts (как у нас в
`apps/api/test/integration/lib/test-app.ts`), различия в порядке
инициализации могут маскировать прод-баги. Проверка-trick: при
любом нетривиальном изменении в `main.ts` смотрите, не отличается
ли логика от test-app.ts. Phase 2.5 фикс init-order был ровно из
этой категории — test-app.ts делал правильно, main.ts — нет.

### 17b.7. Track-маркеры — только локально

Inline-комментарии `// [track-X]` уместны внутри файлов своего
трека (где они помогают grep'ом найти места изменения и понять
контекст). В **shared-файлах** (`app.module.ts`,
`validators/src/index.ts`, `.env.example`, `Sidebar.tsx`,
`worker/src/main.ts`) — **запрещены**, потому что после сведения
треков они только мусорят diff и сбивают import-order. После
phase-2.5 #3 эти shared-файлы очищены.

---



1. `git checkout -b track/C-listings`
2. Прочесть: `PROJECT.md`, `ARCHITECTURE.md` (раздел Listings), `DATABASE.md` (Listing, ListingPhoto, ListingHistory), `API.md` (раздел Объявления), `ROADMAP.md` Трек C.
3. Убедиться, что Zod-схемы для Listings уже в `packages/validators` (фаза 0). Если нет — это блокер, эскалировать.
4. Подзадачи C1...C6 разбить на коммиты по одной.
5. Каждый эндпоинт сначала тест → реализация → проверка через Swagger UI / curl.
6. По мере готовности — проинформировать треки D (search) и F (web), что можно переключаться с моков на реальные эндпоинты.
7. Закрыть трек: PR в main, обновить README, обновить `docs/ROADMAP.md` (отметить выполнение).
