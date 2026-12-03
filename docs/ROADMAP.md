# ROADMAP.md — Avto05.ru

Поэтапный план, рассчитанный на параллельную работу нескольких агентов/команд. Каждая фаза состоит из последовательной части (foundation) и параллельных треков. Треки внутри одной фазы не имеют взаимных блокировок — общаются через зафиксированные контракты.

Легенда: `🔒` — блокирует другие, `∥` — параллельный, `→` — зависит от.

---

## Фаза 0 — Foundation (последовательно, 1 агент) ✅ завершена

**Цель:** репозиторий и контракты готовы для параллельной разработки.

### F0.1 — Репозиторий и tooling

- Инициализация pnpm + Turborepo
- Настройка ESLint, Prettier, TypeScript strict, Husky, lint-staged
- `packages/config` (eslint-config, ts-config, tailwind-preset)
- GitHub Actions: lint + typecheck + test для каждого PR
- CODEOWNERS, PR template, issue templates

### F0.2 — Дизайн-система (skeleton)

- `packages/ui`: Tailwind preset с токенами из `DESIGN_SYSTEM.md`
- shadcn/ui установлен, темизирован
- Storybook поднят, базовые компоненты: Button, Input, Card, Badge
- Логотип нарезан в `packages/ui/assets/logo/`

### F0.3 — База данных

- `packages/db`: Prisma init
- Полная схема из `DATABASE.md` в `schema.prisma`
- Первая миграция `0001_init`
- Seed `dev.ts` (бренды, регионы, демо-юзеры)
- README с инструкцией поднять локальную БД

### F0.4 — Контракты API

- `packages/validators`: Zod-схемы для всех эндпоинтов из `API.md`
- `packages/types`: автогенерация DTO из Zod
- Mock-сервер на основе схем (`@anatine/zod-mock`) — отдаёт фейк по любому endpoint, фронт может работать без бэка

### F0.5 — Инфра skeleton

- `infra/docker`: Dockerfile-шаблоны для api, web, admin, worker
- `infra/compose/dev.yml`: postgres, redis, meilisearch, minio, mailhog, whatsapp-mock (мок Green API)
- `.env.example` для каждого app
- Документ `RUNBOOK.md` — как поднять окружение локально за 5 минут

### F0.6 — NestJS skeleton

- `apps/api`: Nest + Fastify + Prisma + Zod-pipe
- Healthcheck `/health`, `/ready`
- Глобальные интерсепторы: error→Problem+JSON, request-id, logging
- Swagger UI на `/docs`
- Auth модуль-заглушка (JWT-стратегия настроена, эндпоинты возвращают 501)

### F0.7 — Next.js skeleton (web)

- `apps/web`: App Router, Tailwind с пресетом из `packages/ui`
- Layout: header (логотип + поиск + кнопки login/post), footer
- Базовые страницы (заглушки): `/`, `/listing/[shortId]`, `/search`, `/login`, `/me`
- i18n настроен (next-intl, RU)
- SEO base: `app/sitemap.ts`, `robots.ts`, `metadata`

### F0.8 — Admin skeleton

- `apps/admin`: Next.js на отдельном домене/порту
- Login через api, защита по роли MODERATOR/ADMIN
- Layout с боковым меню

**Definition of done фазы 0:**

- `pnpm dev` поднимает всё, web показывает заглушки, api возвращает 200 на `/health`.
- CI зелёный.
- Все контракты опубликованы и доступны фронту через `packages/types`.

---

## Фаза 1 — MVP (параллельно, ~6 треков) ✅ завершена

После фазы 0 распределяем работу по трекам. Треки общаются только через контракты.

### Трек A — Auth & Verification `∥`

**Owner-агент:** auth-agent. Детали — `docs/AUTH_AND_VERIFICATION.md`.

- A1: email-регистрация (`/auth/register`, `/auth/login`, `/auth/email/verify`), Argon2id, MX-валидация, восстановление пароля
- A2: refresh rotation, reuse-detection
- A3: Yandex SmartCaptcha на регистрации/входе/сбросе
- A4: транзакционная почта через UniSender Go (шаблоны: подтверждение email, сброс пароля, уведомления)
- A5: `/me`, `/me/avatar/upload-url`, смена email/пароля
- A6: web-страницы Login / Register / Forgot / Profile / Settings
- A7: rate limiting на auth-эндпоинтах
- A8: **VerificationModule** — Green API адаптер, отправка WhatsApp-кода, селектор аккаунтов (основной + резерв), email-fallback, hook на `/listings/:id/submit`

### Трек B — Catalog & Geo `∥`

**Owner-агент:** catalog-agent.

- B1: импорт справочников (бренды/модели/поколения) — источник: открытые JSON датасеты + ручная доработка
- B2: импорт регионов и городов СКФО + крупных городов РФ
- B3: эндпоинты `/catalog/*`
- B4: админский CRUD каталога (в треке E используется)
- B5: автокомплит `/search/suggest`

### Трек C — Listings core `∥` (→ B доступен по контракту)

**Owner-агент:** listings-agent.

- C1: CRUD `/listings`
- C2: статусы, переходы, история (audit)
- C3: загрузка фото (pre-signed URL → S3 → подтверждение)
- C4: worker-задачи: ресайз, AVIF, EXIF strip, pHash
- C5: `/listings/:id/similar` (по brand+model+year+region)
- C6: автоэкспирация через 60 дней (cron в worker)

### Трек D — Search `∥` (→ C доступен по контракту)

**Owner-агент:** search-agent.

- D1: интеграция Meilisearch
- D2: индексация при изменении Listing (через events → BullMQ)
- D3: эндпоинт `/listings` с фильтрами
- D4: сохранённые поиски + крон рассылки
- D5: гео-поиск по радиусу

### Трек E — Admin & Moderation `∥` (→ A, B, C по контракту)

**Owner-агент:** admin-agent.

- E1: модераторская панель: очередь, апрув/реджект, причины
- E2: админка: пользователи (бан/разбан, изменение роли), каталог CRUD, регионы CRUD
- E3: `ModerationConfig` — UI для toggle премодерации, стоп-слов, перекатегорийных правил
- E4: автомодерация в worker: regex-сканер, blacklist, дедуп по pHash и contentHash
- E5: жалобы — UI и обработка
- E6: audit log — отображение, фильтры
- E7: дашборд (общие метрики)

### Трек F — Web public UI `∥` (→ B, C, D по контракту/моку)

**Owner-агент:** web-frontend-agent.

- F1: главная — категории, топ объявлений, регионы
- F2: страница поиска — фильтры, карта (Yandex Maps), сортировки
- F3: карточка объявления — галерея, характеристики, продавец, похожие, кнопка чата/звонка
- F4: мастер размещения объявления (мульти-шаговая форма)
- F5: личный кабинет — мои объявления, избранное, поиски
- F6: SEO/метатеги, schema.org Vehicle, OG-картинки

**Definition of done фазы 1:**

- Пользователь может зарегистрироваться по email (вручную), подтвердить почту, разместить объявление с верификацией телефона через WhatsApp, найти объявление через фильтры, открыть карточку, добавить в избранное.
- Модератор может одобрить/отклонить объявление.
- Админ может включать/выключать премодерацию глобально.
- Все контракты соблюдены, OpenAPI актуален.

> **2026-12-03:** верификация телефона при публикации больше не требуется — объявление
> выходит и без номера, контакт идёт через чат. См. `docs/AUTH_AND_VERIFICATION.md`
> и `[contract-change 2026-12-03]` в `docs/API.md`.

---

## Фаза 2 — Engagement (параллельно) ✅ завершена

Все треки Phase 2 закрыты к 2026-04-30. Детали по каждому треку — в
`HANDOVER-track-{G,H,I,J,K}.md`.

### Трек G — Chat `∥` ✅

- G1: WebSocket gateway (Socket.IO)
- G2: REST `/conversations`, `/messages`
- G3: web UI чата
- G4: подавление PII (телефоны/email в первом сообщении — warn)
- G5: запрет более N сообщений до ответа
- G6: жалобы из чата

### Трек H — Notifications `∥` ✅

- H1: Email (UniSender Go) — транзакционные шаблоны
- H2: WhatsApp-уведомления о критичных событиях (новый отклик, успешная сделка) — через тот же Green API инстанс с rate-limit
- H3: Web Push (VAPID)
- H4: Telegram-бот для уведомлений (`apps/bot-telegram`) — авторизация в боте через привязку email-аккаунта
- H5: NotificationPreferences UI

### Трек I — Reviews & Trust `∥` ✅

- I1: эндпоинты отзывов
- I2: модерация отзывов (включается через config)
- I3: расчёт рейтинга продавца
- I4: бейджи: «Проверенный», «Дилер», «На сайте N лет»

### Трек J — Billing `∥` ✅

- J1: тарифы CRUD
- J2: ЮKassa интеграция, webhooks
- J3: продвижение объявлений (BOOST, TOP, PREMIUM)
- J4: дилерские пакеты
- J5: история платежей в ЛК

### Трек K — Anti-fraud ✅

- K1: дедупликация фото (pHash) — отчёт админу
- K2: дедуп описаний (MinHash/SimHash)
- K3: blacklist phones/emails/IPs
- K4: device fingerprint
- K5: scoring при сабмите

---

## Фаза 2.5 — Foundation hot-fix ✅ завершена

Изолированный hot-fix-слой между Phase 2 и Phase 3 (2026-05-01). Закрыто 7
cross-cutting долгов:

- **#1 AdminConfig** — key-value runtime store + UI
- **#2 Admin ↔ API JWT мост** — apiClient pattern с retry-on-401
- **#3 Унификация notifications** — единый канал `notification.event`
- **#4 TABLES_TO_TRUNCATE** — удалена мёртвая ссылка на EmailEvent
- **#5 listing.promotion-changed handler** — stub без `meilisearch` dep
- **#6 Message.flaggedPii** — дискретное поле вместо `systemType`-workaround
- **#7 User.rating/reviewsCount** — WONTFIX (схема и спека уже согласованы)

Детали: `HANDOVER-phase-2.5.md`, `docs/CHANGELOG-phase-2.5.md`.

Pending для Phase 3: #4b трек A (5 integration specs), AdminConfig →
worker pub/sub, Meili реальная индексация (трек D Phase 3).

---

## Фаза 3 — Mobile + Расширение

### Трек L — PWA доводка `∥` (раньше остальных в фазе 3)

- Manifest, service worker, offline shell, Web Push, install prompt.

### Трек M — Mobile RN `∥`

- См. `MOBILE.md`. Этот трек — отдельная команда, использует тот же API.

### Трек N — Сравнение и история цены `∥`

- Compare list (до 4 объявлений)
- График цены

### Трек O — VIN и доп. сервисы `∥` ✅ Phase 3 закрыта (free-only)

Реализовано:

- **O1 vin-decode** ✅ — расшифровка VIN через NHTSA vPIC + offline WMI словарь
- **O2 fnp-fssp** ✅ — отчёт по залогам ФНП (Redis cache 24h), ФССП заглушка
- **O3-gibdd** ✅ — deep-links на гибдд.рф/check/auto (без CAPTCHA-bypass)
- **O4 blur** ✅ stub — pipeline + sharp + onnxruntime-node готов, нужна загрузка MIT/Apache ONNX-моделей
- **O6-aggregator** ✅ — `GET /vehicle/report/:vin`: один запрос → VIN + залоги + ГИБДД-ссылки

Отложено на post-release (см. `docs/POST_RELEASE_FEATURES.md`):

- **O3-autokod** — платный B2B-отчёт (Автокод). Запускаем когда появятся платёжеспособные клиенты
- **O5 recognition** — распознавание VIN с фото, требует активных O4-моделей. Phase 4

### Трек P — Multi-category foundation `∥`

- Реализация `Category` + динамические `attributes` форм через JSON Schema
- Один пилотный новый раздел: «Запчасти и аксессуары»
- Если бизнес решает расширяться — далее «Мото», «Спецтехника», «Услуги».

---

## Фаза 4 — Зрелость

- Безопасная сделка (эскроу) с банком-партнёром
- ML-рекомендации (similar items, вы недавно смотрели)
- Аналитический хаб (PostHog dashboards для команды)
- Дилерские API (массовая загрузка через XML/CSV/feeds)
- Telegram Mini App
- Yandex Bonus / партнёрки
- Интеграция со страховыми/кредитными партнёрами
- Расширение на регионы за пределами СКФО

---

## Параллелизация: матрица зависимостей

|                | A    | B    | C    | D    | E   | F   |
| -------------- | ---- | ---- | ---- | ---- | --- | --- |
| **A Auth**     | —    |      |      |      |     |     |
| **B Catalog**  |      | —    |      |      |     |     |
| **C Listings** | mock | mock | —    |      |     |     |
| **D Search**   |      |      | mock | —    |     |     |
| **E Admin**    | mock | mock | mock |      | —   |     |
| **F Web**      | mock | mock | mock | mock |     | —   |

«mock» = на старте трек использует mock-сервер из F0.4, по мере готовности другого трека переключается на реальный API.

## Ответственность одного агента

Один агент берёт **один трек целиком** в фазе. Не дробить трек между двумя агентами без явного нарезания подзадач в `docs/ROADMAP.md` с обновлением.

## Слияние

- Каждый трек — feature branch `track/A-auth`, `track/B-catalog`, ...
- Внутри трека PR-ы на короткоживущие ветки, мерджатся в trunk.
- Большие незаконченные фичи — за feature flag.
- Релизы фазы — semver tag (`v0.1.0` — фаза 1 MVP, `v0.2.0` — фаза 2 и т.д.).
