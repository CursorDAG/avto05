# Web analytics (client-side PostHog)

Трек Q3-analytics (Phase 4). Продуктовая аналитика для `apps/web`.

## Состав

- `posthog.ts` — инициализация, `track()`, `identify()`, `reset()`, consent-gating.
- `hooks.ts` — React-хуки: `useTrackListingView()`, `usePageViewTracker()`.
- `AnalyticsProvider.tsx` — клиентский wrapper в `app/layout.tsx`, запускает `initPostHog()` и трекер `$pageview` на смену pathname.

## Env

Смотрится в `apps/web/src/lib/env.ts`:

- `NEXT_PUBLIC_POSTHOG_KEY` — project API key (phc_*). Пустой → gracefully no-op: `initPostHog` не делает ничего, `track()` молчит. Это нормально для dev/CI/smoke.
- `NEXT_PUBLIC_POSTHOG_HOST` — endpoint. По умолчанию `https://eu.posthog.com` (EU-регион, ближе к юзерам в РФ и под GDPR-friendly политику).

## Consent-gating (152-ФЗ / GDPR)

**Аналитика НЕ работает пока юзер не дал согласие.**

Флаг хранится в `localStorage` под ключом `avto05:analytics-consent`. Значения:

- `'true'` — аналитика активна, `capture()` отправляет события.
- `'false'` или отсутствует — `posthog-js` инициализируется с `opt_out_capturing_by_default: true`, события не уходят.

Для активации:

```ts
import { setAnalyticsConsent } from '@/lib/analytics/posthog';

setAnalyticsConsent(true);  // юзер согласился
setAnalyticsConsent(false); // юзер отозвал
```

> **Следующий трек** поставит cookie-banner с кнопками «принять / отклонить», который дёргает `setAnalyticsConsent`. До тех пор по умолчанию `consent = false`, и это ожидаемое поведение — сайт юридически чистый.

## API

```ts
import { track, identify, reset } from '@/lib/analytics/posthog';

track('listing_clicked', { listingId: 'l_1', position: 3, source: 'search' });
identify('user_123', { email: 'a@b.c' });  // после логина
reset();  // после logout
```

Хуки:

```tsx
import { useTrackListingView } from '@/lib/analytics/hooks';

function ListingPage({ id }: { id: string }) {
  useTrackListingView(id, { categoryId: 'c_1', price: 1_500_000 });
  return <div>...</div>;
}
```

## Список клиентских событий

| Event | Где | Properties |
|-------|-----|------------|
| `$pageview` | `AnalyticsProvider` (смена pathname) | `$current_url`, `pathname`, `url` |
| `listing_viewed` | `ListingViewTracker` на `/listing/[shortId]` | `listingId`, `categoryId?`, `price?` |
| `listing_search` | форма поиска (**TODO**, страница ещё стаб) | `query`, `filtersCount` |
| `listing_filtered` | фасеты (**TODO**) | `category`, `priceMin`, `priceMax`, `region` |
| `listing_clicked` | карточка в ленте (**TODO**) | `listingId`, `position`, `source` |
| `listing_phone_revealed` | кнопка «показать телефон» (**TODO**, UI только в черновом состоянии) | `listingId` |
| `listing_message_sent` | чат (**TODO**) | `listingId` |
| `listing_favorited` | избранное (**TODO**) | `listingId` |
| `signup_started` | `RegisterForm` mount | `source` |
| `signup_completed` | успешный `authApi.register` | `method` |
| `login_completed` | успешный `authApi.login` | `method` |

`TODO` — страница/компонент ещё не реализованы на момент трека Q3. Трекинг добавляется тем треком, который доведёт UI.

## Как добавить новое событие

1. Название в `snake_case` (PostHog-конвенция).
2. Импорт `track` из `@/lib/analytics/posthog`, вызывать в `onSuccess`/после фактического действия, не на клик/hover (кроме специально задуманных impression-событий).
3. Обновить таблицу выше.
4. Для хука — положить рядом с `useTrackListingView` и покрыть тестом.

## Тестирование

Модуль покрыт в `__tests__/`:

- `posthog.test.ts` — `track()`/`identify()` без consent — no-op; с consent — дёргают `posthog-js`.
- `hooks.test.tsx` — `usePageViewTracker` капчит `$pageview` на смену pathname.

Моки `posthog-js` через `vi.mock`. В `vitest.setup.ts` мокаем `@/lib/env` и `next/navigation` глобально; для аналитических тестов `next/navigation` моки переопределяются локально через `vi.mock` в самом тестовом файле.

## Локальный дебаг

- Создать бесплатный проект на PostHog Cloud (EU).
- `NEXT_PUBLIC_POSTHOG_KEY=phc_xxx` в `.env`.
- В DevTools → Application → Local Storage: `avto05:analytics-consent=true`.
- PostHog UI → Activity → Live events.
