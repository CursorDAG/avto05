# HANDOVER — 2026-10-25: модерация, SEO, безопасность, жалобы

Продолжение работы после серии этапов A–D. Всё ниже — уже в репозитории и проверено.

## Как поднять стек

```bash
docker compose -f infra/compose/dev.yml up -d   # postgres:5433, redis, minio, meili, mailhog, wa-mock
pnpm --filter @avto05/api dev        # :4000 (Swagger /docs)
pnpm --filter @avto05/web dev        # :3100
pnpm --filter @avto05/admin dev      # :3001
pnpm --filter @avto05/worker dev     # :4100
```

Учётки (сид): `admin@avto05.ru`, `moderator@avto05.ru`, `user@avto05.ru` — пароль `password123`.
Капча: в dev API принимает `captchaToken: 'dev'` (см. `DEV_BYPASS_TOKENS` в `captcha.service.ts`).

## Что уже сделано

### A. Закрытие функциональных дыр
- **Валидация query в API**: `ZodValidationPipe` проверяет и `query` (раньше `@Query(pipe)` был no-op → `?limit=abc` давал 500).
  Файл: `apps/api/src/common/pipes/zod-validation.pipe.ts` + spec.
- **«Мои объявления»** `/me/listings`: публикация черновика, «Продано», «Снять», «Удалить».
  `apps/web/src/app/me/listings/page.tsx`, `components/me/MyListingsView.tsx`, методы в `lib/api/listings.ts`.
- **Гостевые 401 убраны**: маркер сессии `avto05_has_session` (`lib/auth/session-marker.ts`) в AccountMenu/RecentlyViewed/ReviewsListWithViewer.
- **Cookie-баннер** поднят над нижней навигацией (`bottom-20` до `lg`).

### B. SEO и производительность
- **Sitemap** с объявлениями (пагинация по 100) + бренды: `apps/web/src/app/sitemap.ts`.
- **H1 на главной**, единственный `<main>` на странице.
- **JSON-LD Vehicle**: абсолютные картинки, канонические `fuelType`/`vehicleTransmission`, `url`, `offers.seller/itemCondition`; запчасти — `Product` c `sku`.
- **Картинки карточек**: `thumbUrl` (WebP), seed-превью в `apps/web/public/seed/thumbs/*.webp`.
- **Логотип**: `packages/ui/assets/logo/logo-horizontal.webp` (560×172), `Logo.tsx` отдаёт его.
- **ISR**: `revalidate = 60` + `generateStaticParams` (последние 100). В проде: `/listing/*` → `s-maxage=30`, `/parts` → `s-maxage=300`.

### C. Безопасность и админка
- **Подпись admin-сессии**: `payload.HMAC-SHA256` (Web Crypto) в `apps/admin/src/lib/session-codec.ts`. Старые cookie несовместимы — нужен повторный вход.
- **CSP / Permissions-Policy / HSTS(prod)** для сайта и админки; iframe OpenStreetMap разрешён.
- **Пользователи** `/users`: поиск, фильтры, бан/разбан (отзыв refresh-токенов + `AdminAction`).
- **Смена роли** `PATCH /admin/users/:id/role`: ADMIN/SUPERADMIN, нельзя себе и последнему админу. MFA нет — правило промежуточное (`docs/API.md`).

### D. Жалобы и E2E
- `POST /v1/reports` (LISTING/USER/REVIEW), дедупликация 409, запрет на своё/неопубликованное. `apps/api/src/modules/reports/`.
- `GET /admin/reports`, `POST /admin/reports/:id/resolve` (`NONE|WARN|HIDE_LISTING|BAN_USER`). `apps/api/src/modules/admin/reports/`.
- `HIDE_LISTING`: PUBLISHED → REPORTED → REJECTED через `ModerationService.unpublishForReport`.
- UI: `components/listing/ReportButton.tsx` (модалка, причины по типу, кнопка в карточке отзыва); админка `/reports`.
- E2E: `e2e/moderation-publish.spec.ts`, `e2e/reports.spec.ts`. Запуск: `pnpm --filter @avto05/web test:e2e:smoke`.

### Документация
- `docs/API.md` — контрактные изменения помечены `[contract-change]`.
- CHANGELOGs: `apps/admin/CHANGELOG.md` (0.4.0), `apps/web/CHANGELOG.md` (0.5.0).

## Состояние данных (dev)

- Объявлений: 8 `PUBLISHED`, 2 `SUBMITTED` (демо для очереди).
- 1 открытая жалоба (демо в `/reports`).

## Проверки перед коммитом

```bash
pnpm typecheck                  # 13/13
pnpm lint                       # 12/12
pnpm --filter @avto05/api test  # 412 тестов
pnpm --filter @avto05/web test:e2e:smoke
```

## Известные проблемы / ловушки

1. **Легаси e2e красные**: `auth.spec.ts`, `compare.spec.ts`, `dismantlers.spec.ts`, `offline.spec.ts` устарели (ищут «Ваше имя» вместо «Имя», ждут `serviceWorker.ready`, зависят от MailHog). Задача: актуализировать или `test.fixme`.
2. **`next build` на Windows** падает на standalone (EPERM symlink) → `pnpm --filter @avto05/web build:local` (`NEXT_STANDALONE=0`). В Docker standalone остаётся.
3. **sharp не установлен** → оптимизация `next/image` не включена; карточки на `unoptimized` + готовые превью.
4. **Throttle**: `POST /listings/:id/submit` — 5/час. Сброс ключей: `docker exec avto05-redis redis-cli --scan --pattern '*throttle*'`.
5. **Главная — `no-store`**: персонализация читает cookie истории поиска.
6. **MFA нет** — смена роли без второго фактора.
7. **Sitemap** одним файлом (потолок 1000); при росте — sitemap-index (`generateSitemaps`).

## Следующие шаги (по приоритету)

1. **Легаси e2e**: починить или пометить `test.fixme` + задача.
2. **Лимиты из env** (`LISTING_SUBMIT_LIMIT` и т.п.) для dev/e2e.
3. **MFA** для смены ролей (или только SUPERADMIN).
4. **Sitemap-index** при >1000 объявлений.
5. **Политика автоскрытия** после N жалоб (порог + анти-абьюз).
6. **Включить next/image** (нужен sharp) — шаг к LCP < 2.5s.

## Обновление после хендовера (вечер 2026-10-25)

Закрыто:

- **Легаси e2e** — `auth`, `compare`, `dismantlers`, `offline` починены; полный прогон
  `pnpm --filter @avto05/web test:e2e` — 17/17 зелёный (смоук стабилизирован).
- **Лимиты из env** — `RateLimit(name)` + `THROTTLE_*`/`AUTH_*` переменные; в dev
  дефолты мягче (см. `apps/api/README.md`, `docs/API.md`).
- **Sitemap-index** — `/sitemap.xml` + шарды `/sitemap/[id].xml` (`apps/web/src/lib/sitemap-data.ts`).
- **next/image** — `sharp` в `@avto05/web`, `unoptimized` убран, отдаётся AVIF/WebP.
- **Демо-разборка** в seed (`dealer@avto05.ru`) — `/dismantlers` и e2e на реальных данных.
- **Автоскрытие после N жалоб** (п.5) — `ReportAutoHideService`: уникальные «не новые»
  жалобщики за окно, порог в AdminConfig (5/24ч/24ч), PUBLISHED → REPORTED + история +
  удаление из поиска; откат, если модератор отклонил все жалобы. Анти-абьюз: свежие
  аккаунты не считаются.
- **Смена ролей — только SUPERADMIN** + **MFA (TOTP)**: закрыт пункт 3 контракта.
  Эндпоинты `/me/mfa/*`, шифрование секрета AES-256-GCM (`MFA_SECRET_KEY`),
  резервные коды, защита от повтора кода; смена роли требует `x-mfa-code`.
  В админке — страница «Безопасность» (включение/отключение, резервные коды) и
  поле кода в строке пользователя. Миграция `20261025203300_mfa_totp`.
- Мелочи: исправлена ссылка сброса пароля (`/reset`), автоподтверждение OTP телефона.

## Редизайн: светлая синяя тема (2026-10-26)

- **Бледно-синяя база**: нейтрали переведены в прохладную blue-gray шкалу
  (`--neutral-*`), страница — `#FAFDFF` с минимальным градиентом
  (`--page-gradient`, fixed), текст `#17232E`, прохладные тени.
- **Акцент из логотипа**: `brand.accent.500 #0E6E9F` + зелёный `#1A7C48`;
  красный — только логотип и `danger`. CTA — градиент `#0E6E9F → #0B7A74`.
- **Поисковая полоса** (`HomeHero`, ≥lg): градиентное небо, горы, матовый поиск;
  без слогана/бейджа/H1 (H1 — `sr-only`), на мобильном полоса скрыта.
- **Объявления первыми**: категории — чипы под поиском, лента сразу после них,
  города/марки ниже; нули скрыты, города — чипы, маркеры доверия под поиском.
- Избранное (localStorage) на карточках и на странице объявления; свои иконки
  категорий (стопка, машина с искрой, спидометр, колесо; +40% размера);
  «LADA (BA3)» → «LADA» в плитках марок.
- Цветные акценты (алый/розовый, изумруд, светло-голубой, салатовая CTA) и
  анимации: появление карточек, блик по фото/кнопкам, пламя избранного;
  `prefers-reduced-motion` отключает.
- Секции: градиентные черты у заголовков, иконки в плитках категорий.
- Превью/откат без пересборки: `/?brand=classic` — прежний красный вид (slate,
  белый фон, плоские кнопки, без декора), `/?brand=logo` — новая тема.
- Скриншоты до/после: `docs/design/preview/`; капча — в брендовых тонах.

Закрыто всё из списка «Следующие шаги». `pnpm build` на Windows теперь проходит
(standalone включается только на не-Windows, `NEXT_STANDALONE=1` — принудительно),
sitemap шардируется по курсорам без потолка в 1000 URL. Дальше — только продуктовые
задачи из `docs/ROADMAP.md` (сделка/эскроу, ML-рекомендации, дилерские API).
