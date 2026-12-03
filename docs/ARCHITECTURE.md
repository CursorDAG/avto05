# ARCHITECTURE.md — Avto05.ru

## Высокоуровневая схема

```
┌──────────────┐ ┌──────────────┐ ┌────────────────┐
│  Web (Next)  │ │ iOS / Android│ │ Telegram Bot   │
└──────┬───────┘ └──────┬───────┘ └───────┬────────┘
       │                │                  │
       │   HTTPS / WSS  │                  │
       └────────┬───────┴──────────────────┘
                ▼
        ┌───────────────┐
        │   API Gateway │ (Nginx + rate limit + WAF basic)
        └───────┬───────┘
                ▼
   ┌────────────────────────────────────────────┐
   │              API service (NestJS)          │
   │  Auth │ Listings │ Search │ Chat │ Admin   │
   └──┬─────┬─────┬──────┬──────┬──────┬────────┘
      │     │     │      │      │      │
      ▼     ▼     ▼      ▼      ▼      ▼
   Postgres Redis MeiliS3/MinIO BullMQ  WebSocket
                  search                gateway
                                          ▲
                                          │
                                  ┌───────┴───────┐
                                  │ Notifications │
                                  │ (push/sms/tg) │
                                  └───────────────┘
```

## Монорепозиторий

`pnpm` + `Turborepo`. Структура:

```
avto05.ru/
  apps/
    web/             # Next.js 15 (App Router) — публичный сайт + личный кабинет
    admin/           # Next.js — админка/модераторка (отдельный домен admin.avto05.ru)
    api/             # NestJS — REST + WebSocket gateway
    worker/          # NestJS standalone — BullMQ воркеры (модерация, индексация, рассылки)
    bot-telegram/    # grammy.js — Telegram-бот
    mobile/          # (фаза 3) Expo / React Native
  packages/
    ui/              # shadcn/ui + кастомные компоненты, Storybook
    config/          # eslint, tsconfig, tailwind preset
    types/           # общие типы DTO (генерируются из OpenAPI/Zod)
    db/              # Prisma schema + миграции + seed
    validators/      # Zod-схемы (расшариваются между web/api/mobile)
    icons/           # SVG-спрайт + Lucide реэкспорт
    sdk-web/         # тонкий клиент API для web (fetch + типы)
    sdk-mobile/      # клиент API для RN
    analytics/       # обёртка над Plausible/PostHog
  docs/              # см. ниже
  infra/
    docker/          # Dockerfile-ы по сервисам
    compose/         # docker-compose для dev/staging/prod
    nginx/
    k8s/             # (опционально, фаза 3)
    terraform/       # (опционально)
  .github/workflows/
```

## Стек

### Frontend (web, admin)

- Next.js 15 (App Router, RSC, Server Actions для форм)
- React 19
- TypeScript strict
- Tailwind CSS + дизайн-токены из `DESIGN_SYSTEM.md`
- shadcn/ui как база компонентов
- TanStack Query для клиентских запросов
- React Hook Form + Zod
- next-intl для i18n
- Framer Motion для микроанимаций
- next/image (AVIF/WebP)

### Backend (api, worker)

- NestJS 11+
- Fastify под капотом (быстрее Express)
- Prisma ORM
- PostgreSQL 16
- Redis 7 (кеш, rate limit, BullMQ, Pub/Sub для WS)
- BullMQ для очередей
- Socket.IO (или ws + кастомный протокол) — чат, нотификации
- class-validator + class-transformer (DTO) — но контракты публикуем как Zod в `packages/validators` для общности с фронтом
- OpenAPI генерация автоматически
- JWT (access 15 мин) + Refresh (30 дней, ротация, в HttpOnly cookie на web; в защищённом storage на mobile)

### Поиск

- **Meilisearch** (старт) — быстро, просто, хорошие морфология и typo-tolerance из коробки.
- При росте > 5М документов — миграция на Elasticsearch/OpenSearch.
- Индексируем: Listing (марка, модель, год, цена, регион, координаты, текст описания, статус).

### Хранилище медиа

- **MinIO** (self-hosted, S3-совместимый) на старте.
- Pre-signed upload URL — клиент льёт напрямую в S3.
- Pipeline обработки в worker: ресайз (320/640/1280/1920), AVIF/WebP, blur госномера (через ML), perceptual hash, EXIF-стрип.
- Раздача через Nginx + Cache-Control immutable, опционально Cloudflare/CDN.

### Платежи

- ЮKassa (основной)
- Tinkoff Acquiring (резерв)
- Webhooks → BullMQ → `ListingPromotion` (независимые продвижения: «ТОП» и «Срочно» могут быть активны одновременно; ранжирование — `promotionRank` в Meilisearch)

### Карты

- Yandex Maps JS API (web) — лучшая детализация по РФ
- MapKit / Google Maps (mobile, нативные)

### Регистрация и верификация

Подробности — `docs/AUTH_AND_VERIFICATION.md`. Кратко:

- **Регистрация:** только email + пароль с ручным вводом, без OAuth (требования российского законодательства). Капча Yandex SmartCaptcha. Транзакционная почта через UniSender Go.
- **Верификация телефона** через WhatsApp — **не** при регистрации и **не** обязательна для публикации. Объявление можно разместить без номера: тогда на карточке остаётся только чат. Если номер указан и не подтверждён — на карточке плашка «номер не подтверждён». Отправка кода с подключённого WhatsApp-аккаунта владельца через **Green API** (рублёвая оплата за инстанс, без per-message). Резервный аккаунт на подхвате при бане/лимите.
- **Fallback** при недоступности WhatsApp — отправка кода на email пользователя.

### Push

- FCM (Android) + APNS (iOS) — через Firebase Cloud Messaging как единая точка.
- Web Push (VAPID) — для PWA.

### Аналитика

- **Plausible** (self-hosted) — публичная аналитика без cookies, GDPR/152-ФЗ-friendly.
- **PostHog** (self-hosted) — продуктовая аналитика, feature flags, session replay.
- **Sentry** — ошибки front + back (self-hosted GlitchTip как бюджетная альтернатива).

### Логи и мониторинг

- Loki + Promtail + Grafana
- Prometheus + Grafana — метрики API/DB/Redis
- Uptime Kuma — пинги и алерты в Telegram

## Сервисный layout API

NestJS — модули:

- `AuthModule` — регистрация по email/паролю, восстановление, MFA для админов (детали в `docs/AUTH_AND_VERIFICATION.md`)
- `VerificationModule` — верификация телефона через WhatsApp (Green API) при размещении объявлений
- `UsersModule` — профиль, верификация, отзывы
- `CatalogModule` — справочники: бренды, модели, поколения, кузова, регионы, города (read-only для клиентов, write — admin)
- `ListingsModule` — CRUD объявлений, статусы, черновики
- `MediaModule` — pre-signed upload, метаданные
- `SearchModule` — обёртка над Meilisearch, сохранённые поиски
- `ChatModule` — диалоги, сообщения, WebSocket gateway
- `FavoritesModule`
- `NotificationsModule` — email / WhatsApp / push
- `ModerationModule` — правила, очередь, действия
- `BillingModule` — тарифы, счета, ЮKassa-вебхуки
- `PromotionsModule` — поднятие, выделение, премиум
- `AdminModule` — административные эндпоинты (защищены ролью)
- `AnalyticsModule` — события на сервер
- `ReportsModule` — жалобы пользователей

Каждый модуль изолирован: своя папка, controllers/services/dto/events. Кросс-модульное общение — через события (EventEmitter2) либо через явные сервисы (нет magic DI кругов).

## Авторизация и роли

Роли (битовые флаги в JWT):

- `GUEST` — не залогинен, только чтение
- `USER` — обычный пользователь
- `VERIFIED_USER` — прошёл верификацию паспорт+СТС
- `DEALER` — дилерский аккаунт
- `MODERATOR` — доступ в модераторку
- `ADMIN` — полный доступ
- `SUPERADMIN` — управление ролями + критичные операции, MFA обязательна

Permissions через CASL (declarative, расшаривается с фронтом для условного UI).

## Модерация

**Включается/выключается** через `ModerationConfig` (single row в БД, кешируется в Redis):

- `premoderationEnabled: boolean` — глобально
- `premoderationByCategory: Record<CategoryId, boolean>`
- `autoModerationRules: Rule[]` — стоп-слова, телефоны, hash-blacklist
- `firstNListingsRequireReview: number` — для новичков
- `escalateToHumanIfScoreAbove: number`

Pipeline объявления:

1. `DRAFT` — пользователь редактирует
2. `SUBMITTED` → попадает в очередь
3. **Auto-moderation** (worker): regex/AI score → `AUTO_REJECTED` | `AUTO_APPROVED` | `NEEDS_HUMAN`
4. **Если** `premoderationEnabled = false` и `AUTO_APPROVED` → сразу `PUBLISHED`
5. **Иначе** — модератор видит в очереди, решает: `PUBLISHED` | `REJECTED(reason)` | `NEEDS_EDIT`
6. После публикации возможны жалобы → `REPORTED` → обратно в очередь

История изменений — `ListingHistory` (audit log).

## Безопасность

- HTTPS везде, HSTS, CSP, COOP/COEP
- Rate limit per IP / per user / per endpoint (Redis)
- CSRF: SameSite=Lax cookies + double-submit token для не-GET
- Защита от перебора OTP-кода: max 5 попыток / 30 мин (любой канал)
- Argon2id для паролей
- Refresh token rotation + reuse detection → выкидываем все сессии
- Anti-fraud: device fingerprint, geo-velocity, blacklist phone/email/IP
- 152-ФЗ: согласие на обработку ПДн при регистрации, политика, право на удаление
- Backups Postgres ежедневно (pg_basebackup + WAL-G в S3), retention 30 дней
- Секреты: Doppler / SOPS + git-crypt; в проде — переменные окружения через systemd EnvironmentFile или k8s Secrets

## Кеширование

- Каталог (бренды/модели/регионы) — Redis, TTL 1 час, инвалидация по тегу при изменении админом.
- Карточка объявления — ISR в Next.js + `revalidateTag` на изменение.
- Список объявлений на главной — ISR 60s.
- Профиль продавца — кеш 5 мин.

## Принципы для параллельной разработки

1. **Контракт раньше реализации.** Сначала Zod-схема в `packages/validators` + OpenAPI, потом эндпоинт.
2. **Mock-режим** API: каждый эндпоинт умеет отдавать фейковые данные при `MOCK=1` — фронт не блокируется бэком.
3. **Feature flags** через PostHog — мерджим в main незаконченные фичи за флагом.
4. **Trunk-based**, короткоживущие ветки, обязательный CI: lint + typecheck + test + e2e smoke + build.
5. **Версионирование API**: префикс `/api/v1`. Breaking change → `/api/v2`, старая версия живёт минимум 6 месяцев (важно для мобилок).

## Дев-окружение

```
docker-compose.dev.yml:
  postgres, redis, meilisearch, minio, mailhog, whatsapp-mock (мок Green API)
```

`pnpm dev` поднимает web (3000), admin (3001), api (4000), worker, bot.

См. `docs/DEPLOYMENT.md` для prod (создаётся отдельно при необходимости — `connections.md` подключается).
