# @avto05/mock-api

Fastify-сервер: отдаёт фейковые ответы для всех эндпоинтов Avto05 API на основе
Zod-схем из `@avto05/validators`.

## Запуск

```bash
pnpm --filter @avto05/mock-api dev
```

Дефолтный порт — `4001` (`MOCK_PORT`).

- `GET /openapi.json` — OpenAPI 3.1 документ.
- `GET /docs` — Swagger UI.
- Все пути из `docs/API.md` смонтированы под `/v1/*`.

## Переключить web на мок

```bash
NEXT_PUBLIC_API_URL=http://localhost:4001/v1 pnpm --filter @avto05/web dev
```

## Поведение

- Запрос валидируется по Zod-схеме `request.body|query|params`. Если не проходит —
  `422` с `Problem+JSON`.
- Тело ответа генерируется через `@anatine/zod-mock` (faker под капотом),
  строго соответствует объявленной response-схеме.
- Stateless: `POST` не сохраняет данные. Это намеренно — фронт работает независимо
  от состояния, бэкенд появится в F0.6.
