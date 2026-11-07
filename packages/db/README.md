# @avto05/db

Prisma-схема, миграции и seed для Avto05.ru. Источник правды — `docs/DATABASE.md`.

## Стек

- PostgreSQL 16
- Prisma 6.x (`prisma`, `@prisma/client`)
- `tsx` для запуска seed-скрипта

## Переменные окружения

| Переменная | Назначение |
|-----------|-----------|
| `DATABASE_URL` | DSN PostgreSQL, например `postgresql://avto05:avto05@localhost:5432/avto05?schema=public` |

Дефолты для локалки лежат в корневом `.env.example`.

## Быстрый старт (dev)

```bash
# 1. Поднять Postgres (один раз):
docker compose -f infra/compose/dev.yml up -d postgres

# 2. Сгенерировать клиент:
pnpm --filter @avto05/db generate

# 3. Применить миграции (создаст БД из prisma/migrations):
pnpm --filter @avto05/db migrate:deploy
# или для dev (с автогенерацией новых):
pnpm --filter @avto05/db migrate:dev

# 4. Засидить демо-данными (DATABASE_URL должен быть в окружении —
#    Prisma Client не читает .env сам; можно взять из корневого .env):
$env:DATABASE_URL='postgresql://avto05:avto05@localhost:5433/avto05?schema=public'
pnpm --filter @avto05/db seed:dev

# 5. Открыть Prisma Studio:
pnpm --filter @avto05/db studio
```

## Скрипты

| Команда | Что делает |
|---------|-----------|
| `pnpm generate` | `prisma generate` |
| `pnpm migrate:dev` | `prisma migrate dev` (создаёт миграцию из изменений schema) |
| `pnpm migrate:deploy` | Применить готовые миграции (для prod/CI) |
| `pnpm studio` | Веб-UI Prisma Studio |
| `pnpm seed:dev` | Заполнить БД демо-данными (бренды, модели, регионы СКФО, 3 юзера, демо-листинги) |
| `pnpm reset` | Сбросить БД и пересеить (`migrate reset --force --skip-seed && seed:dev`) |
| `pnpm typecheck` | TypeScript strict check |

## Что в seed-е

- **Бренды/модели:** 22 бренда (Lada, Toyota, Kia, Hyundai, BMW, Mercedes-Benz, Audi, VW, Renault, Nissan, Mazda, Honda, Ford, Skoda, Mitsubishi, Lexus, Chery, Geely, Haval, Changan, УАЗ, ГАЗ), по 2–4 популярных модели у каждого.
- **Гео:** 7 регионов СКФО (Дагестан, Чечня, Ингушетия, КБР, КЧР, Северная Осетия, Ставропольский край) и 16 городов.
- **Юзеры:** `superadmin@avto05.ru` (SUPERADMIN — единственная роль, которой
  доступна смена ролей), `admin@avto05.ru` (ADMIN), `moderator@avto05.ru` (MODERATOR),
  `user@avto05.ru` (USER), `dealer@avto05.ru` (USER + профиль дилера). Пароль — `password123`.
- **Дилеры:** демо-разборка «Авторазборка «Кавказ»» (`DISMANTLING`, `ACTIVE`, Махачкала) —
  наполняет `/dismantlers` и e2e `dismantlers.spec.ts`. Идемпотентно через upsert.
- **Объявления:** 8 демо-листингов в статусе PUBLISHED + 2 SUBMITTED (очередь модерации).
- **ModerationConfig:** singleton с `premoderationEnabled: true`.
- **AdminConfig:** флаги модерации/антифрода + автоскрытие по жалобам
  (`moderation.autoHideReportsThreshold` = 5, `autoHideWindowHours` = 24,
  `autoHideMinAccountAgeHours` = 24).

## Использование клиента

```ts
import { prisma } from '@avto05/db';

const users = await prisma.user.findMany();
```

`prisma` — singleton, безопасный для Next.js dev hot-reload (хранится на `globalThis`).

Типы Prisma реэкспортируются из пакета:

```ts
import type { User, Listing, ListingStatus } from '@avto05/db';
import { Prisma } from '@avto05/db';
```

## Миграции

- Только через Prisma Migrate, никогда не редактировать применённые миграции.
- `prisma/migrations/0001_init/migration.sql` сгенерирован командой
  `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`
  (БД на момент F0.3 ещё не была поднята).
- Перед merge — review SQL diff.
