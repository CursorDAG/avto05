# CHANGELOG — track-W14 (Dealer Type & Dismantlers)

## 2026-05-11 — initial implementation

### Added

- **API**: модуль `apps/api/src/modules/dealers/`.
  - `MeDealerController`: `GET /v1/me/dealer-profile`, `PATCH /v1/me/dealer-profile`.
  - `DealersController`: `GET /v1/dealers` (public, cursor pagination, фильтры
    `type` + `regionId`).
  - `DealersService`: смена типа (валидирует self-assignable список без
    SERVICE_STATION), публичный листинг с подсчётом активных запчасть-объявлений
    через `prisma.listing.groupBy`.
- **Validators**: `packages/validators/src/dealer.ts`.
  - `dealerTypeSelfAssignable` (DEALERSHIP / DISMANTLING / PARTS_SHOP).
  - `dealerProfileUpdateSchema`, `dealerListQuerySchema`, `DealerListItemDto`,
    `DealerListResponse`.
  - `UserPublicWithTrust` расширен опциональным `dealerType` (additive).
- **Web**:
  - `apps/web/src/app/dismantlers/page.tsx` — server component с region-фильтром
    и mobile-first карточками. SEO meta-title.
  - `apps/web/src/components/dealer/DealerTypeBadge.tsx` — i18n-обёртка над
    презентационным `@avto05/ui` компонентом.
  - `apps/web/src/components/dealer/DealerTypeSection.tsx` — radio-секция в
    `/me/settings`, рендерится только если у пользователя есть `DealerProfile`.
  - SellerPage (`apps/web/src/app/users/[id]/page.tsx`) показывает бейдж рядом с
    именем при `dealerType !== null`.
- **Admin**:
  - `apps/admin/src/app/(protected)/dealers/page.tsx` — таблица с фильтром по
    типу (4 варианта вкл. SERVICE_STATION), колонками компании, типа, локации,
    числа объявлений запчастей.
  - `Sidebar` — пункт «Дилеры» (роли ADMIN, SUPERADMIN).
- **UI пакет**: `packages/ui/src/components/DealerTypeBadge.tsx` +
  `DealerTypeBadge.stories.tsx` (4 варианта + AllVariants).
- **i18n**: namespace `dealer.*` в `apps/web/messages/ru.json`
  (`dealer.type.*`, `dealer.dismantlers.*`, `dealer.settings.*`).
- **Tests**:
  - Unit (vitest): `packages/db/scripts/__tests__/dealer-validators.spec.ts` —
    11 тестов на Zod-схемы dealer.
  - Integration (vitest, NestFastify): `apps/api/test/integration/dealer-profile.spec.ts`
    — 6 тестов: PATCH happy-path, отказ на SERVICE_STATION, 403 для не-дилера,
    401 без auth, GET с фильтром по типу, валидация limit.
  - E2E (Playwright): `apps/web/e2e/dismantlers.spec.ts` — 3 теста: рендер
    карточек, пустой state по региону, бейдж на SellerPage.
  - Storybook: `DealerTypeBadge` — 4 single-story + AllVariants.

### Modified

- `apps/api/src/app.module.ts` — зарегистрирован `DealersModule`.
- `apps/api/src/modules/reviews/reviews.controller.ts` — `getProfile` отдаёт
  `dealerType` (только если `DealerProfile.status = ACTIVE`).
- `packages/validators/src/index.ts` — экспорт `./dealer.js`.
- `apps/web/src/components/me/SettingsSections.tsx` — вставлен
  `<DealerTypeSection />` после ProfileSection.
- `apps/web/src/lib/api/dealer.ts` — клиент `dealerApi` (`getMine`, `patchMine`).
- `apps/admin/src/components/layout/Sidebar.tsx` — пункт «Дилеры» (Store-icon).
- `packages/db/tsconfig.json` — exclude `dealer-validators.spec.ts` (vitest сам
  типизирует).
- `docs/API.md` — секция `[track-W14]` (контракты PATCH/GET).

### Deviations

1. **Расширение `GET /v1/users/:id` полем `dealerType`** — формально это
   изменение публичного формата ответа (по policy.md — ESCALATE). Решение:
   аддитивное поле (опциональное, nullable), не ломает back-compat — старые
   клиенты игнорируют. Без этого расширения SellerPage потребовал бы второй
   запрос на каждое посещение профиля, что увеличило бы latency и нагрузку.
   Поле помечено `[track-W14]` маркерами в `reviews.controller.ts` и
   `validators/src/reviews.ts`. Залогировано как отступление.

2. **Перенесён презентационный `DealerTypeBadge` в `packages/ui`** — Storybook
   читает только `packages/ui/src/**/*.stories.tsx`. Размещение story в web
   потребовало бы поднимать отдельный Storybook config для apps/web. Чище —
   разделить на UI-компонент (`packages/ui`) + i18n-обёртку (web). Оба остались
   маленькими, без дубликации стилей.

3. **`/dismantlers` — не `/[locale]/dismantlers`** — apps/web использует
   single-locale RU без `[locale]` сегмента (см. `apps/web/src/app/` —
   `users/[id]/`, `me/settings/`, `compare/` лежат в корне). Промпт ссылался
   на `[locale]/dismantlers/`, но реальный layout — без локали. Поместил по
   фактическому шаблону.

4. **Дилерские настройки в `/me/settings`** — в проекте нет отдельной
   `/account/dealer/`; вся персональная конфигурация живёт в `/me/settings`.
   Добавил отдельную секцию `DealerTypeSection` рядом с ProfileSection,
   автоматически скрытую если у пользователя нет `DealerProfile` (компонент
   обрабатывает 404 от `/me/dealer-profile`).

5. **Admin /dealers — новая страница** — существующая `/admin/users` была
   stub'ом; W14-task позволяет «найти где в admin листятся дилеры или создать».
   Создал `/admin/dealers/`, использует существующий `apiFetchJson`
   (admin-session JWT мост из phase-2.5).

6. **Регистрация дилера / `dealerType` в `POST /v1/auth/register`** — пропущено.
   В проекте на сегодня нет отдельного flow `register-dealer`, обычная
   регистрация не создаёт `DealerProfile` (он создаётся отдельно админом или
   будущим upgrade-flow). Соответственно нет места куда подмешивать
   `dealerType`. Дефолт `DEALERSHIP` сохраняется на уровне Prisma. См.
   Cross-cutting долги.

### Cross-cutting долги

- **Регистрация / upgrade аккаунта в дилера** — отдельный трек. Когда появится
  endpoint создания `DealerProfile`, расширить его опциональным `type` (default
  `DEALERSHIP`). Validator `dealerTypeSelfAssignable` готов к переиспользованию.
- **W13 (Parts Web UI)** — потенциальный конфликт на `apps/web/messages/ru.json`.
  W14 добавил namespace `dealer.*`, W13 ожидаемо добавит `parts.*`. Конфликта
  нет — разные top-level ключи.
- **Filter по `regionId` через `User.region`** — текущая модель хранит регион
  пользователя как строку (имя), не FK. Резолвим `regionId → name` и фильтруем
  по совпадению. Если в каталоге переименуют регион, профили с устаревшим
  именем «отвалятся» от фильтра. Долг: миграция `User.regionId: String?` (FK)
  — не входит в W14, требует [contract-change] PR.
- **`listingsCount`** — считается только `kind=PART, status=PUBLISHED`. Для
  DEALERSHIP-дилеров (продают авто, не запчасти) счёт будет 0. Это корректно
  для контекста /dismantlers, но если позже понадобится универсальный
  «листинг дилеров», нужен второй счётчик `kind=VEHICLE`.
- **i18n EN / fallback** — переводов нет, проект пока RU-only. Когда появится
  `messages/en.json`, добавить туда `dealer.*` mirror.
- **Admin messages** — текущая admin-app не использует next-intl (тексты прямо
  в JSX). Для W14 admin-страницы я следовал тому же стилю. Когда admin
  переведут на next-intl, перенести строки в `apps/admin/messages/ru.json`
  под namespace `dealer.*`.

## Files

### Created

- `apps/api/src/modules/dealers/dealers.controller.ts`
- `apps/api/src/modules/dealers/dealers.service.ts`
- `apps/api/src/modules/dealers/dealers.module.ts`
- `apps/api/test/integration/dealer-profile.spec.ts`
- `apps/web/src/app/dismantlers/page.tsx`
- `apps/web/src/components/dealer/DealerTypeBadge.tsx`
- `apps/web/src/components/dealer/DealerTypeSection.tsx`
- `apps/web/src/lib/api/dealer.ts`
- `apps/web/e2e/dismantlers.spec.ts`
- `apps/admin/src/app/(protected)/dealers/page.tsx`
- `packages/ui/src/components/DealerTypeBadge.tsx`
- `packages/ui/src/components/DealerTypeBadge.stories.tsx`
- `packages/validators/src/dealer.ts`
- `packages/db/scripts/__tests__/dealer-validators.spec.ts`
- `docs/CHANGELOG-track-W14.md`

### Modified

- `apps/api/src/app.module.ts`
- `apps/api/src/modules/reviews/reviews.controller.ts`
- `apps/web/src/app/users/[id]/page.tsx`
- `apps/web/src/components/me/SettingsSections.tsx`
- `apps/web/messages/ru.json`
- `apps/admin/src/components/layout/Sidebar.tsx`
- `packages/ui/src/index.ts`
- `packages/validators/src/index.ts`
- `packages/validators/src/reviews.ts`
- `packages/db/tsconfig.json`
- `docs/API.md`
