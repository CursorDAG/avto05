# HANDOVER — продолжение работы после перезагрузки ПК

**Дата:** 2026-05-01
**Статус:** Phase 1 (MVP baseline) код готов, гейты зелёные (typecheck/lint/120 тестов), весь dev-стек поднимается, базовый smoke-тест UI пройден (регистрация end-to-end, каталог, логин, админка).

---

## Что уже сделано

### 1. Cross-track integration patches (применены к коду)

- **RequireVerifiedPhoneGuard** подключён на `POST /listings/:id/submit`
  - Файл: `apps/api/src/modules/listings/listings.controller.ts` — добавлен импорт и `@UseGuards(RequireVerifiedPhoneGuard)` к методу `submit()`
  - Файл: `apps/api/src/modules/listings/listings.module.ts` — `VerificationModule` добавлен в `imports`

- **AvatarS3Service удалён, унифицирован с canonical S3Service**
  - Удалён файл: `apps/api/src/modules/users/avatar/avatar.s3.service.ts`
  - `apps/api/src/modules/users/avatar/avatar.service.ts` — теперь использует `S3Service` из `modules/storage/`
    - `presignPut(key, contentType, contentLength, ttl)` → `presignPut({ key, contentType, contentLength, expiresInSeconds: ttl })`
    - `head(key)` теперь возвращает `HeadObjectCommandOutput | null` (поля `ContentLength`, `ContentType` с заглавных)
  - `apps/api/src/modules/users/users.module.ts` — `AvatarS3Service` убран из `providers` (StorageModule @Global, DI работает автоматом)
  - Тесты `apps/api/test/users/avatar.spec.ts` обновлены под новую форму mock'ов

- **RolesGuard** — дублей нет, проверено grep'ом, существует только `apps/api/src/common/auth/roles.guard.ts`

### 2. Гейты были зелёные ДО smoke-теста

- `pnpm typecheck` — 11/11
- `pnpm lint` — 10/10
- `pnpm test` — 5/5 (82 api тестов, 3 web)

### 3. Подготовка инфры для smoke-теста

- `.env` создан из `.env.example`
- **ВАЖНО:** `POSTGRES_PORT=5433` и `DATABASE_URL=...localhost:5433...` — другой проект `fatiha_postgres` занимает 5432. Можно вернуть 5432, если тот контейнер остановить.
- Docker compose поднят, миграции и сид каталога прогнаны (50 марок, 428 моделей, 231 поколение, 23 региона, 32 города). Данные сохранены в named volumes.
- Перед перезагрузкой контейнеры остановлены через `docker compose -f infra/compose/dev.yml stop`. Перезапуск: `docker compose -f infra/compose/dev.yml --env-file .env up -d`.

---

## Сессия 2026-05-01: блокеры dev-стека закрыты, smoke-тест прошёл

Эта сессия (агент №3) занималась фазой "поднять dev-стек целиком и пройти UI smoke-test". Поверх предыдущего ESM/CJS-фикса вскрылись три независимых блокера инфраструктуры — все закрыты архитектурно (не точечными патчами). Ниже — что и почему.

### Блокер 1: загрузка `.env` для api/worker

**Симптом:** `pnpm dev` → `DATABASE_URL: Required, JWT_SECRET: Required, ...`. Оказалось, ни api, ни worker не подгружали `.env` — `loadEnv()` читает только `process.env`. Turbo лишь декларирует `.env` в `globalDependencies` (для cache invalidation), но не инжектит переменные.

**Фикс:** `apps/api/package.json` и `apps/worker/package.json` — `dev` скрипт теперь использует `node --env-file=../../.env ...` (нативный Node 20+ флаг). Никакого `dotenv` в зависимостях.

Также:
- `apps/web/.env` и `apps/admin/.env` созданы из соответствующих `.env.example` (Next.js сам подхватывает `.env` из своей папки).
- `S3_PUBLIC_BASE_URL` в корневом `.env` был пуст → ставит схему валидации `z.string().url()`. Заполнено как `http://localhost:9000/avto05-media` (MinIO).

### Блокер 2: tsx (esbuild) **молча игнорирует** `emitDecoratorMetadata` (главный)

**Симптом:** API стартовал, но Nest падал на DI: `Nest can't resolve dependencies of the MailerProcessorRunner (?, Symbol(...))`. Затем — каскадом — то же на `ListingPhotosService`, `AvatarService` и т.д. Только конструкторы со **смешанным** внедрением (часть параметров с `@Inject(...)`, часть позиционные через тип-классы).

**Корневая причина:** проверил прямым вызовом `esbuild.transform(..., { tsconfigRaw: { emitDecoratorMetadata: true } })` — на выходе **0 вызовов** `Reflect.metadata("design:paramtypes", ...)`. Esbuild эмитит `__decorateClass([Injectable()], Bar)`, но НЕ эмитит метадату типов параметров, даже когда флаг включён. Это давнее ограничение esbuild ([issue #257](https://github.com/evanw/esbuild/issues/257)). Юнит-тесты (vitest на esbuild) этого не ловили, потому что не идут через настоящий Nest-контейнер.

**Почему тестов на этот путь не было:** агент №1 опубликовал 82 unit-теста, но ни одного e2e/integration теста бутстрапа AppModule. После этой фазы такие тесты обязательны.

**Архитектурное решение** — заменить транспайлер dev-режима на SWC. Аргументы:
1. SWC корректно эмитит decorator metadata (это стандартный путь для NestJS-ESM, тот же подход в `nest start --swc`).
2. Roadmap содержит ещё 9+ NestJS-треков (Phase 2: Chat/Notifications/Reviews/Billing/Anti-fraud; Phase 3: ещё 5; Phase 4: …). Каждый агент пишет идиоматический Nest код `private readonly x: Service` — патчить вручную ~30 ctor'ов сейчас и заставлять всех будущих агентов помнить про `@Inject(Class)` — заведомо ломкий контракт.
3. Bundle production не растёт (Nest строится через `tsc` в `dist/`); добавляется только dev-зависимость.

**Что сделано:**
- Установлены `@swc-node/register` и `@swc/core` как **dev-зависимости** workspace root (через `pnpm add -w -D`).
- `apps/api/package.json` и `apps/worker/package.json` — `dev` скрипт:
  ```
  node --import @swc-node/register/esm-register --watch --env-file=../../.env src/main.ts
  ```
- `tsx` оставлен в проекте — им продолжают пользоваться скрипты в `packages/db` (seed, validate-catalog, import-catalog) — там декораторов нет и проблемы тоже нет.
- Промежуточный эксперимент с `verbatimModuleSyntax: true` откачен (он не помогал — проблема не в elision, а в esbuild emit). Оставлены только корректные правки `import type {...}` для `OnModuleDestroy`/`CanActivate`/`ExecutionContext` — они идиоматичнее и работают со всеми транспайлерами.

### Блокер 3: tailwind-preset как CJS в ESM-пакете

**Симптом:** Web-стек выдавал каскад "Module not found: Can't resolve './common.js'" на каждый импорт из `@avto05/validators`. Под капотом крашился `tailwind.config.js` Next.js → `ReferenceError: require is not defined at packages/ui/tailwind-preset.js:9`.

**Корневая причина:** `packages/ui` и `packages/config` объявлены как `"type": "module"` (ESM), но их `tailwind-preset.js` использовали CJS `module.exports = ...` и `require(...)`. Под Node-ESM `.js` в ESM-пакете трактуется как ESM → `require` undefined. Tailwind-конфиг падал → webpack падал на любом импорте → отображалось как "не могу разрешить модули validators".

**Фикс:**
- `packages/config/tailwind-preset.js` → `tailwind-preset.cjs` (форсит CJS независимо от `type` пакета).
- `packages/ui/tailwind-preset.js` → `tailwind-preset.cjs`.
- В обоих `package.json` обновлены `exports["./tailwind-preset"]` и `files`.

### Блокер 4: webpack не резолвит `.js` → `.ts`

**Симптом:** После фикса 3 — Next.js webpack всё ещё кричал "Can't resolve './common.js'". TypeScript codebase повсеместно использует import path с `.js` расширением (так требует ESM); `tsconfig moduleResolution: Bundler` это поддерживает, но Next 15 webpack — НЕТ из коробки для `transpilePackages`.

**Фикс:** в `apps/web/next.config.mjs` и `apps/admin/next.config.mjs` добавлен `webpack(config){...}` хук с `resolve.extensionAlias = { '.js': ['.ts','.tsx','.js'], '.mjs': ['.mts','.mjs'], '.cjs': ['.cts','.cjs'] }`. Это стандартное решение для NodeNext+webpack.

### Прочие точечные правки

- `packages/db/src/runtime.cjs`: переписан с объектного литерала `module.exports = { … }` на форму `exports.X = …` — оказалось, `cjs-module-lexer` корректно парсит только первые 2-3 ключа объектного литерала, когда значения — member-expression (`PrismaPkg.OtpChannel`). Форма `exports.X = …` работает всегда.

### Проверка прохождения smoke-теста

Все запущено через `pnpm dev` (api :4000, web :3000, admin :3001, worker :4100, mock-api :4001):

- ✅ `GET /` → 200, дизайн рендерится (логотип, hero, навигация)
- ✅ `GET /catalog` → 200, видны 50 марок из сида
- ✅ `GET /login` → 200, форма
- ✅ `GET /register` → 200, форма
- ✅ Регистрация end-to-end через UI: ввод email/имени/пароля + dev-skip captcha + submit → API создаёт `User { status: PENDING_EMAIL }`, ставит job в `mail` queue, inline worker отправляет verification email через MailHog. UI отображает success-стейт со ссылкой "Перейти в личный кабинет".
- ✅ `GET /v1/health` → `{"status":"ok"}`
- ✅ `POST /v1/auth/register` (прямой curl) → создаёт пользователя с полным payload
- ✅ Admin :3001 → редирект на `/login` админки, форма "Вход для модераторов"

### Гейты после всех правок

- `pnpm -r typecheck` — 11/11 ✅
- `pnpm -r lint` — 10/10 ✅
- `pnpm -r test` — 120/120 (api 82 + db 27 + worker 8 + web 3) ✅

### Что КРИТИЧНО учесть следующему агенту

1. **Не трогать `tsx` в скриптах `packages/db`** — там нет декораторов, проблемы нет, swc там избыточен.
2. **Все новые apps на NestJS должны использовать `node --import @swc-node/register/esm-register`** в dev-скрипте — иначе DI снова сломается. Закрепить в track-template или в `docs/AGENT_GUIDE.md` (TODO для следующего агента).
3. **Все Next.js apps должны иметь `extensionAlias` в `next.config.mjs`** — без него webpack не найдёт ESM-импорты с `.js`.
4. **Гейт `pnpm test` в api НЕ покрывает бутстрап AppModule.** Юнит-тесты используют моки. Нужен e2e-тест в `apps/api/test/integration/`, поднимающий настоящий Nest container — иначе следующая регрессия декораторной метадаты пройдёт незамеченной до момента запуска UI.
5. **Не запускать `pnpm dev` без поднятой инфры** — API упадёт на коннекте к Postgres/Redis/Minio. Команда: `docker compose -f infra/compose/dev.yml --env-file .env up -d`. POSTGRES_PORT=5433 (5432 занят `fatiha_postgres` — другой проект пользователя).

---

## История прежних фаз (агент №1 → №2)



### Что сделано

Реализован Вариант А из плана ниже — CJS-shim для `@avto05/db`:

- Создан `packages/db/src/runtime.cjs` — литеральные `exports.X = ...` для singleton `prisma` + `Prisma`, `PrismaClient` и всех 19 prisma-енумов (`OtpChannel`, `OtpPurpose`, `UserStatus`, `ListingStatus`, ...). Форма `exports.X = …` (а не объектный литерал) — потому что `cjs-module-lexer` v2 при объектном литерале успевает прочитать только первые 2-3 ключа со member-expression значениями и падает.
- `packages/db/package.json`: conditional exports — `types: ./src/index.ts`, `default: ./src/runtime.cjs`. Типы тянет tsc, рантайм — Node ESM (через tsx).
- `src/index.ts` оставлен как был (`export * from '@prisma/client'`) — нужен только для типов.

### Проверено

- `node --input-type=module -e "import { OtpChannel, prisma, ... } from '@avto05/db'"` — все enum-значения резолвятся.
- `pnpm -r typecheck` — 11/11
- `pnpm -r lint` — 10/10
- `pnpm -r test` — 88/88 (api 82, web 3, прочие 3)

### Что дальше

Запустить Docker Desktop, поднять инфру и пройтись по UI-сценариям через CDP-хелпер (см. ниже).

---

## История блокера (для контекста)

### Симптом

При запуске `pnpm --filter @avto05/api dev` (через `tsx watch`) Node ESM падает:

```
SyntaxError: The requested module '@avto05/db' does not provide an export named 'OtpChannel'
```

То же самое для `OtpPurpose`, `UserStatus`, `Prisma`, `ListingStatus` и других runtime-значений из `@prisma/client`.

### Корневая причина

1. `packages/db/src/index.ts` делает `export * from '@prisma/client'`
2. `@prisma/client` — CJS-пакет. Его `index.js` использует:
   ```js
   module.exports = { ...require('.prisma/client/default') }
   ```
3. Node.js `cjs-module-lexer` НЕ умеет статически анализировать `...require(...)` spread, поэтому видит у модуля только `default` export
4. ESM-импорт `import { OtpChannel } from '@avto05/db'` падает на этапе линковки модулей
5. Typecheck не падает, потому что `.d.ts` Prisma корректно экспортирует все имена — проблема ТОЛЬКО в рантайме

### Что я перепробовал (всё откатил, файл сейчас в исходном состоянии)

- `import PrismaPkg from '@prisma/client'` + `export const { OtpChannel, ... } = PrismaPkg` + `export type * from '@prisma/client'`
  - Runtime ОК, но сломалось declaration merging для enum-типов: TS видел `OtpChannel` как value-only, не как тип
- Переименование с алиасами (`PrismaValue as Prisma` и т.д.) — не помогло
- Явные `export type X = Y` для каждого enum — не успел доделать, начал ломать другие места

### Текущее состояние `packages/db/src/index.ts`

Откачен в исходный (рабочий для typecheck) вид с `export * from '@prisma/client'` — этот вариант проходит typecheck/lint/test, но **API не запускается**.

---

## План для следующего агента

### Вариант А (рекомендую): CJS-shim для @avto05/db

1. Создать `packages/db/src/runtime.cjs` (или `.js`) с явными литеральными `module.exports`:
   ```js
   const PrismaClient = require('@prisma/client');
   module.exports = {
     prisma: ...,
     Prisma: PrismaClient.Prisma,
     PrismaClient: PrismaClient.PrismaClient,
     OtpChannel: PrismaClient.OtpChannel,
     OtpPurpose: PrismaClient.OtpPurpose,
     UserRole: PrismaClient.UserRole,
     UserStatus: PrismaClient.UserStatus,
     ListingStatus: PrismaClient.ListingStatus,
     VerificationStatus: PrismaClient.VerificationStatus,
   };
   ```
   `cjs-module-lexer` УМЕЕТ парсить такой литерал — Node ESM получит named exports.

2. В `packages/db/package.json` настроить conditional exports:
   ```json
   "exports": {
     ".": {
       "types": "./src/index.ts",
       "default": "./src/runtime.cjs"
     }
   }
   ```
   Типы — из TS-файла (для tsc), рантайм — из shim'а.

3. Сам `src/index.ts` оставить как есть для типов (`export * from '@prisma/client'`), но рантайм-логику singleton'а перенести в shim.

### Вариант Б: предкомпилировать @avto05/db в dist/

Менее удобно — потеряется HMR при правке `prisma`, но решит проблему: tsc emit'ит `export const` в .js-файл с явными именами.

### Вариант В: импортировать из @prisma/client напрямую

Refactor 14 файлов в apps/api: `import { OtpChannel } from '@prisma/client'` вместо `from '@avto05/db'`. Самый "грязный", но понятный способ. `@avto05/db` остаётся только для singleton `prisma`.

---

## Что делать после починки блокера

1. `docker compose -f infra/compose/dev.yml --env-file .env up -d` — поднять инфру (пройдёт мгновенно, volumes сохранены)
2. `pnpm dev` — запустить api/web/admin параллельно (api на :4000, web на :3000, admin на :3001)
3. Использовать CDP-хелпер из `~/.claude/CLAUDE.md` (`d:/tmp/claude-browser/browser.mjs`) для прохода по сценариям:
   - Регистрация → OTP → логин (web)
   - Создание объявления → загрузка фото → submit
   - Поиск/каталог
   - Админка: логин → дашборд → модерация
4. Логи API/Web/Admin писать в `tail -f` чтобы ловить серверные ошибки

## Известное

- В `.env` `POSTGRES_PORT=5433` (5432 занят `fatiha_postgres`)
- `apps/web/.env.example` указывает `NEXT_PUBLIC_API_URL=http://localhost:4000/v1`
- `apps/admin` бежит на :3001 (хардкод в `next dev -p 3001`)
- `WORKER_INLINE=1` в .env — пока worker процессоры выполняются inline в API процессе (track A договорились с track C, апвейт когда apps/worker полностью поднимется)
- Логотип `packages/ui/src/components/Logo.tsx` переписан как inline-SVG (раньше был JPG с белым фоном — пользователь забраковал)

## Файлы, к которым агент должен обращаться

- `CLAUDE.md` — общие правила проекта
- `docs/ROADMAP.md` — фазы и треки
- `docs/AGENT_GUIDE.md` — правила работы агентов
- `docs/API.md` — контракты эндпоинтов
- `docs/DATABASE.md` — схема БД
- Этот файл (`HANDOVER.md`) — где остановились

---

## Пользователь

- Не разработчик-кодер, а оркестратор
- Гит ещё не инициализирован — будем делать `git init` + `v0.1.0` тег только при подготовке к деплою
- Важно: общение строго на русском, с диакритикой, без эмодзи если не просил
- Говорил "это просто катастрофа и ужас" про старый JPG логотип — критику принимает прямо, любит конкретику
