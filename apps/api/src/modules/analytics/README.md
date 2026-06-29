# Analytics module (server-side PostHog)

Трек Q3-analytics (Phase 4). Отправляет продуктовые события в PostHog Cloud.

## Состав

- `posthog.service.ts` — `PostHogService` (Injectable). Оборачивает `posthog-node`. Экспортируется из глобального `AnalyticsModule`, доступен без явного `imports` в потребителях.
- `analytics.module.ts` — регистрирует сервис.

## Env

Проверяется в `apps/api/src/config/env.ts`:

- `POSTHOG_SERVER_KEY` — ingest-ключ (project API key). Если пустой — сервис gracefully no-op: `capture()` и `identify()` ничего не делают, `shutdown()` не вызывается. Это корректное состояние для локалки/CI.
- `POSTHOG_HOST` — endpoint. Для РФ-региона по умолчанию `https://eu.posthog.com`.

## Использование

```ts
import { PostHogService } from '../analytics/posthog.service.js';

@Injectable()
export class SomeService {
  constructor(private readonly analytics: PostHogService) {}

  async doThing(userId: string, listingId: string): Promise<void> {
    // ... бизнес-логика
    this.analytics.capture({
      distinctId: userId,
      event: 'listing_created',
      properties: { listingId },
    });
  }
}
```

`AnalyticsModule` помечен `@Global()`, дополнительный `imports` не нужен.

## Список серверных событий

| Event | Где | Когда |
|-------|-----|-------|
| `listing_created` | `ListingsService.createDraft` | POST `/v1/listings` → 201 |
| `listing_published` | модерация (PR) | после approval (**TODO**, модерации ещё нет) |
| `listing_rejected` | модерация (PR) | после rejection (**TODO**) |
| `payment_completed` | billing webhook | успешная оплата (**TODO**, ставим когда B2B-подписки) |

`distinctId` для всех серверных событий — `userId` (`sub` из JWT). Для неавторизованных событий сервер не капчит (у нас такие события только на фронте с session id).

## Добавление нового события

1. Проверь что название в `snake_case` (PostHog-конвенция).
2. Инжектируй `PostHogService` в сервис, вызывай `capture()` после того как бизнес-операция зафиксировалась в БД (не внутри транзакции — чтобы rollback не слал события).
3. Зафиксируй событие и список properties в таблице выше.
4. Unit-тест на вызов `capture()` (мокать `posthog-node` как в `__tests__/posthog.service.test.ts`).

## Локальный дебаг

- Без `POSTHOG_SERVER_KEY` события не отправляются, но и не ломают API. В логах ловится одно предупреждение при старте.
- Для smoke: завести бесплатный PostHog Cloud, создать проект, скопировать project API key (phc_*) в `.env` как `POSTHOG_SERVER_KEY`.
- При желании можно добавить `console.log` в `capture()` под `NODE_ENV=development` — не коммитить.

## Ограничения этого трека

- Не создаём своих дашбордов — используем PostHog UI.
- Не сохраняем события в свою БД — PostHog хранит сам.
- Без cookie-banner события с фронта реально не летят (см. `apps/web/src/lib/analytics/README.md`). Сервер в этой связке работает независимо — он капчит backend-действия по `userId` и не требует consent из браузера, т.к. это логирование действий уже авторизованного пользователя (правовая база — ст. 6(1)(f) GDPR / legitimate interest; для 152-ФЗ это обработка в рамках исполнения договора оферты).
