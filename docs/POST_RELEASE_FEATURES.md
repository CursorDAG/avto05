# Post-Release фичи — план развития после публичного запуска

Этот документ собирает фичи, которые **сознательно отложены** на пост-релизный период. Стратегия Avto05.ru: запустить полностью бесплатным сервисом для физлиц, набрать аудиторию, и только когда появится платёжеспособный спрос — расширять платными интеграциями.

**Когда смотреть:** при планировании Phase 5+, при запросах от B2B-клиентов, при ревью бэклога.

---

## 1. O3-autokod — расширенный отчёт по VIN (платная версия)

### Контекст

В Phase 3 трек O3 был запланирован как интеграция с **Автокод B2B API** (https://b2b.autokod.ru). Полный отчёт по авто: история регистраций, ДТП с фото повреждений, пробег по ТО, ОСАГО/КАСКО, такси/каршеринг, залоги, ограничения, расчёт стоимости.

В Phase 3 от трека отказались — нет смысла оплачивать B2B-подписку без платёжеспособной аудитории. Вместо этого реализован **O3-gibdd** (бесплатные deep-links на гибдд.рф) + **O6-aggregator** (единый бесплатный отчёт через `/vehicle/report/:vin`).

### Когда подключать

Триггер для возврата к O3-autokod:
- В сервисе зарегистрированы автосалоны, готовые платить за расширенные отчёты
- Сформировался поток B2B-покупателей подписок (>50 платных юзеров/мес)
- Юр.отдел подтвердил коммерческие условия Автокод
- Есть деньги на B2B-депозит (typical: 30-100k₽/мес минимум)

### Что нужно купить

1. **B2B-аккаунт Автокод** — регистрация юр.лица, договор, тарифный план
   - Сайт: https://b2b.autokod.ru
   - Минимальный тариф: проверить актуальные на момент покупки (исторически от 30k₽/мес)
   - Получить: API Key + Client Secret
2. **Альтернативы для оценки:**
   - АвтоТека (Авито) — https://autoteka.ru/business
   - Carfax (если расширяемся за РФ)
   - НБКИ Premium — кредитная история, не для VIN

### Технический план интеграции

**Цель:** добавить трек платных отчётов БЕЗ ломания бесплатного `/vehicle/report/:vin`.

#### Структура

```
apps/api/src/modules/autokod/
├── autokod.module.ts
├── autokod.controller.ts          # GET /autokod/:vin/report (auth required)
├── autokod.service.ts             # бизнес-логика + кэш
├── clients/
│   └── autokod.client.ts          # HTTP клиент к B2B API
├── guards/
│   └── paid-subscription.guard.ts # проверка активной подписки юзера
└── __tests__/
    └── autokod.service.spec.ts
```

#### Контракт endpoint

```ts
GET /autokod/:vin/report
Authorization: Bearer <jwt>           // юзер должен быть авторизован
X-Subscription-Tier: premium-vin      // проверяется guard'ом

Response 200:
{
  vin: string
  registrations: Array<{ owner, ownerType, region, period }>
  accidents: Array<{ date, region, severity, damageMap, photoUrls }>
  mileage: Array<{ source, date, value }>
  insurance: { osago: [...], kasko: [...] }
  taxi: boolean
  carsharing: boolean
  pledges: [...]                       # дублируется с O2/ФНП — берём из Autokod (точнее)
  restrictions: [...]                   # дублируется с deep-link ГИБДД — берём из Autokod
  estimatedPrice: { min, avg, max, currency: 'RUB' }
  reportUrl: string                     # PDF на стороне Автокод
  fetchedAt: string
  cached: boolean
}

Response 402 Payment Required:
{ error: 'subscription_required', upgradeUrl: '/pricing' }

Response 429:
{ error: 'autokod_rate_limit', retryAfter: <seconds> }
```

#### БД-модели (новая миграция)

```prisma
model VehicleReport {
  id             String   @id @default(cuid())
  vin            String   @unique
  payload        Json     // полный JSON ответа
  fetchedAt      DateTime
  expiresAt      DateTime // обычно +30 дней (Автокод TTL)
  fetchedByUserId String?
  costRub        Decimal  @db.Decimal(10, 2)  // сколько мы заплатили Автокод за этот отчёт
  createdAt      DateTime @default(now())

  @@index([vin])
  @@index([expiresAt])
}

model UserSubscription {
  id          String   @id @default(cuid())
  userId      String   @unique
  user        User     @relation(fields: [userId], references: [id])
  tier        String   // 'free' | 'premium-vin' | 'business'
  reportsLeft Int      @default(0)  // или unlimited если -1
  validUntil  DateTime
  ...
}
```

#### Интеграция в O6 (`/vehicle/report/:vin`)

В существующем `vehicle.service.ts`:
- При вызове проверить наличие активной подписки у юзера (если есть)
- Если есть — параллельно с FNP/GIBDD дёрнуть `AutokodService.report(vin)`
- Merge в response через новое поле `premium?: AutokodReport`
- Если нет подписки — поле отсутствует, всё работает как сейчас

```ts
// vehicle.service.ts (псевдокод)
async getReport(vin: string, userId?: string) {
  const tasks = [
    this.vinService.decode(vin),
    this.reportService.byVin(vin),
    Promise.resolve(this.gibddService.links(vin)),
  ];
  if (userId && await this.subscription.hasPremium(userId)) {
    tasks.push(this.autokodService.report(vin));
  }
  const results = await Promise.allSettled(tasks);
  // ... merge
}
```

#### Кэширование

Автокод обычно тарифицирует **за каждый запрос** (5-50₽ за VIN). Поэтому:
- **Обязательно** кэшировать в `VehicleReport` БД (не Redis — нужна персистентность для финансового учёта)
- TTL 30 дней (обычный срок актуальности отчёта)
- Перед тем как делать платный запрос — проверить кэш
- Учёт `costRub` для биллинга и аналитики

#### Контроль расходов

- **Дневной лимит** `AUTOKOD_DAILY_BUDGET_RUB` в env (например 5000₽ → ~150 запросов/день при цене 30₽)
- При превышении — 503 + alert в Sentry/Slack
- **Алерты** при росте cost/day > 30%

### Roadmap до интеграции

| Фаза | Что делаем |
|------|-----------|
| Phase 4-5 (бесплатный релиз) | Не подключаем |
| После 1-2k активных юзеров | Опрос: готовы ли платить за расширенный отчёт? |
| Готовность B2B-сегмента | Регистрируем юр.лицо, заключаем договор Автокод |
| Реализация трека | 1 спринт (5-7 дней): миграция, модуль, guard, тесты, биллинг |

### Запасные варианты, если Автокод не получим

- **Автокод как реселлер** (если самим не дают B2B) — есть посредники
- **АвтоТека по партнёрке** — Авито отдаёт API партнёрам с долей выручки
- **Сборка из публичных** — комбинация ФНП + ФССП + ГИБДД scrape (с CAPTCHA-solver сервисом). Юридически серое, не рекомендую.

---

## 2. O5-vin-recognition — распознавание VIN с фото

См. отдельный документ `docs/ROADMAP.md` блок «Phase 4 Track O5».

Кратко: пользователь фотографирует VIN с шильдика → ML-модель распознаёт → автозаполнение поиска. Требует завершённого O4 (ML pipeline, ONNX runtime).

---

## 3. O4-blur — продакшен-модели для blur ✅ активировано (T4-o4-models, 2026-05-04)

**Статус:** активировано. В Phase 4 трек `T4-o4-models` подобрал permissive-licensed ONNX-модели, адаптировал pre/post-processing под их форматы и задокументировал источники + SHA-256 в `apps/worker/models/README.md`.

Выбранная конфигурация (см. `.orchestrator/answers/T4-o4-models.md`, опция A):

- **Plate:** `yolos-small-finetuned-license-plate-detection` (Apache-2.0, HF onnx-community mirror)
- **Face:** `SCRFD-500m` (MIT upstream deepinsight/insightface, Apache-2.0 HF mirror)

Active-режим включается автоматически, когда оба файла лежат в `apps/worker/models/`. Stub-fallback сохранён: если модели отсутствуют — воркер логирует `blurMode: stub` и job'ы завершаются без ошибок.

Чек-лист восстановления моделей, команды `curl -L`, чек-суммы и требования к формату → `apps/worker/models/README.md`. Dockerfile воркера (`apps/worker/Dockerfile`, stage `AS models`) скачивает и валидирует модели на этапе build.

---

## 4. Прочие платные интеграции (на будущее)

- **PSC API** — платный сервис проверок (альтернатива Автокод)
- **NBKI/OKB** — кредитная история (для риск-скоринга в B2B-аренде)
- **Telematics API** (Cesar Satellite, GPS-Trace) — для трекинга арендованного авто
- **Strahovkaru API** — массовые расчёты ОСАГО для автосалонов

Все эти треки следуют тому же паттерну, что и O3-autokod: stub-mode → опрос рынка → договор → реализация → guard по подписке.

---

## Принципы при добавлении платных треков

1. **Не ломаем бесплатный flow.** Бесплатные endpoint'ы (`/vehicle/report/:vin` без auth) работают как раньше.
2. **Кэшируем всё что стоит денег** — БД, не Redis.
3. **Гард по подписке** — отдельный NestJS guard, не зашиваем проверку в каждый сервис.
4. **Учёт стоимости** — поле `costRub` в каждой записи + дневной лимит.
5. **Изолированный модуль** — каждый платный сервис = отдельный NestJS module + DI-токен. Если завтра отказываемся — выключаем модуль в `app.module.ts`, остальное работает.
6. **Опциональное расширение `/vehicle/report/:vin`** — премиум-данные подмешиваются в существующий контракт через новое поле, без breaking change.
