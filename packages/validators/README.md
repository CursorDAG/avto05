# @avto05/validators

Zod-схемы и контракты API. Источник правды для:

- NestJS контроллеров (`apps/api`) — валидация запросов/ответов.
- Next.js (`apps/web`, `apps/admin`) — формы и типизированный fetch.
- Mock-сервера (`apps/mock-api`) — генерация фейковых ответов.
- Генерации OpenAPI 3.1 документа (`openApiDocument()`).

## Принципы

- Один `z.object` на DTO. Композиция через `.extend`, `.partial`, `.pick`.
- Все enum-литералы — в `src/enums.ts` (синхронизировано вручную с `packages/db/prisma/schema.prisma`; TODO: автогенерация).
- Метаданные для OpenAPI — через `.openapi({ ... })`.
- Контракты неизменяемы — изменение только через PR `[contract-change]`.

## Использование

```ts
import { LoginRequest, openApiDocument } from "@avto05/validators";
LoginRequest.parse({ email: "a@b.ru", password: "...", captchaToken: "..." });
```
