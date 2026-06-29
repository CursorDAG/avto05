# RUNBOOK — локальное окружение Avto05.ru за 5 минут

> Цель: после `git clone` поднять полный стек и начать разработку.

## Требования

- **Node.js 20+** (см. `.nvmrc`)
- **pnpm 9+** (включить через `corepack enable`)
- **Docker Desktop** или Docker Engine 24+ с плагином `compose`
- ~4 ГБ свободной RAM, ~5 ГБ диска

## Шаги

```bash
# 1) Установить корректные версии
corepack enable
corepack prepare pnpm@9.15.0 --activate
node --version   # должен быть v20.x

# 2) Установить зависимости монорепы
pnpm install

# 3) Подготовить .env
cp .env.example .env
# Дефолты подходят для локального запуска. Заполнять секреты не нужно.

# 4) Поднять инфраструктуру
docker compose -f infra/compose/dev.yml --env-file .env up -d

# 5) Проверить, что всё живо
docker compose -f infra/compose/dev.yml ps
curl -s http://localhost:7700/health      # meilisearch
curl -s http://localhost:9000/minio/health/live  # minio
curl -s http://localhost:3030/health      # whatsapp-mock
curl -s http://localhost:8025             # mailhog UI

# 6) Запустить приложения (когда будут реализованы apps/*)
pnpm dev
```

## Порты

| Сервис        | Порт        | Назначение               |
| ------------- | ----------- | ------------------------ |
| web           | 3000        | Публичный сайт (Next.js) |
| admin         | 3001        | Админка (Next.js)        |
| api           | 4000        | NestJS REST + WebSocket  |
| postgres      | 5432        | БД                       |
| redis         | 6379        | Кеш / BullMQ / Pub/Sub   |
| meilisearch   | 7700        | Поиск                    |
| minio         | 9000 / 9001 | S3 API / MinIO Console   |
| mailhog       | 1025 / 8025 | SMTP / Web UI            |
| whatsapp-mock | 3030        | Мок Green API            |

Все порты переопределяются переменными в `.env` (см. `.env.example`).

## Полезные команды

```bash
pnpm dev                                              # все приложения параллельно
pnpm --filter @avto05/web dev                         # одно приложение
pnpm lint                                             # проверка стиля
pnpm typecheck                                        # типы
pnpm test                                             # тесты
pnpm format                                           # автоформат

docker compose -f infra/compose/dev.yml logs -f api   # логи сервиса
docker compose -f infra/compose/dev.yml down -v       # снести с volumes
```

## Доступы (dev)

- **Postgres**: `postgresql://avto05:avto05@localhost:5432/avto05`
- **MinIO Console**: http://localhost:9001 — `avto05minio` / `avto05minio-secret`
- **MailHog UI**: http://localhost:8025
- **Meilisearch master key**: `masterKey-dev-change-me` (см. `.env`)

## Траблшутинг

- **`pnpm install` падает на Husky**: запустите `pnpm install --ignore-scripts` либо убедитесь, что папка является git-репозиторием (`git init`).
- **Порт занят**: переопределите соответствующий `*_PORT` в `.env`.
- **MinIO не стартует**: проверьте, что `S3_ACCESS_KEY` ≥ 3 символов и `S3_SECRET_KEY` ≥ 8 символов.
- **Postgres healthcheck красный**: `docker compose down -v` и снова `up -d` (поможет при смене паролей).
