# Production deployment

Avto05 runs as two application processes: the Next.js web service on port 3000
and the NestJS API on port 4000. The public reverse proxy keeps the API under
`/api/v1` and forwards it to the API service; the browser must never use a
localhost API URL.

## Производительность и кэш

- **Postgres pool**: при прямом подключении к Postgres добавьте в `DATABASE_URL`
  `connection_limit=30&pool_timeout=20`; за PgBouncer — `pgbouncer=true&connection_limit=10`.
  Дефолтный пул Prisma мал для 100+ одновременных запросов.
- **Redis**: каталог кэшируется на 1 час (счётчики — 2 минуты), публичная выдача
  объявлений — 10 секунд с версионированием ключа и инвалидацией при
  create/update/archive. Redis обязателен для общей нагрузки нескольких инстансов API.
- **ISR главной**: `revalidate = 60`. Сборка должна видеть API (`NEXT_PUBLIC_API_URL`),
  иначе главная пререндерится пустой; после деплоя прогрейте её `curl -s https://avto05.ru/ >/dev/null`.
  Персонализация витрины догружается клиентом и на ISR не влияет.
- **Сжатие**: nginx должен отдавать `gzip`/`brotli` для HTML, RSC и JSON API
  (`text/html`, `application/json`, `text/x-component`). Не включайте
  `@fastify/compress` в API: замер на 1000 запросах дал p95 672 мс против 240 мс
  без него — CPU Node дороже экономии трафика на локальных SSR-вызовах.
- **Визуальные тесты** (`e2e/visual.spec.ts`) сняты с production-сборки (`next start`);
  на dev-сервере они закономерно расходятся.

For the shared 3K.SU mail relay use these production values in `.env.prod`:

```dotenv
NODE_ENV=production
NEXT_PUBLIC_SITE_URL=https://avto05.ru
NEXT_PUBLIC_API_URL=https://avto05.ru/api/v1
THROTTLE_TRUST_PROXY=1
SMTP_HOST=mail.3k.su
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM="Avto05 <avto05@3k.su>"
```

Port 587 uses STARTTLS. The relay authorizes the website egress IP, so the
empty SMTP credentials are intentional. Keep `tls.rejectUnauthorized=true` and
Use `avto05@3k.su` as SMTP_FROM in production (configured on mail.3k.su relay).
Do not send as `info@avto05.ru` until `avto05.ru` publishes SPF/DKIM:
Gmail rejects such mail with 550 5.7.26 (SPF/DKIM did not pass). `3k.su` already
has `v=spf1 ip4:194.58.114.184 -all`, so the 3k.su sender authenticates.

`THROTTLE_TRUST_PROXY=1` makes the API take the client IP from the
`X-Forwarded-For` hop appended by nginx. Without it every request looks like it
comes from nginx and the per-IP auth limits (5 logins / 5 registrations per hour)
are shared by all users. The API port must not be reachable around nginx.

Before switching traffic, create a dated backup of the current release,
environment file and database, run
`docker compose -f infra/compose/prod.yml --env-file .env.prod config`, then
build the four images and start the stack (see "Docker images"; `migrate` runs
before `api` and `worker`). Verify `/api/v1/health`, `/api/v1/ready`,
`https://avto05.ru`, and one registration email before removing the previous
release.

## Docker images

`infra/compose/prod.yml` builds four images from the repository root:

| Image           | Dockerfile                       | Runs                                                        | Port |
| --------------- | -------------------------------- | ----------------------------------------------------------- | ---- |
| `avto05/api`    | `infra/docker/api.Dockerfile`    | `node --import @swc-node/register/esm-register src/main.ts` | 4000 |
| `avto05/worker` | `infra/docker/worker.Dockerfile` | same loader, `apps/worker`                                  | 4100 |
| `avto05/web`    | `infra/docker/web.Dockerfile`    | Next.js standalone `apps/web/server.js`                     | 3000 |
| `avto05/admin`  | `infra/docker/admin.Dockerfile`  | Next.js standalone `apps/admin/server.js`                   | 3001 |

`api` and `worker` run TypeScript the same way as the systemd units: workspace
packages export raw `.ts`, so there is no `dist/`. The images therefore carry
the full (dev) dependency graph of the app, and the Prisma client is generated
inside the image for `linux-musl`. All images run as the unprivileged `node`
user and define their own `HEALTHCHECK` via Node `fetch` (no curl/wget).
`onnxruntime-node` is glibc-only, so on Alpine the worker's plate-blur detector
runs in its stub mode.

```bash
# .env.prod must exist: compose reads it for build args and env_file.
docker compose -f infra/compose/prod.yml --env-file .env.prod build
docker compose -f infra/compose/prod.yml --env-file .env.prod up -d
```

### Build args

`NEXT_PUBLIC_*` values are inlined into the Next.js bundles at build time and
are passed as build args from `.env.prod`. Changing them requires rebuilding
`web`/`admin`. The Dockerfiles fail when a required value is empty instead of
silently baking in the `localhost` default.

| Image   | Arg                                                       | Example / default                          |
| ------- | --------------------------------------------------------- | ------------------------------------------ |
| `web`   | `NEXT_PUBLIC_API_URL` (required)                          | `https://avto05.ru/api/v1`                 |
| `web`   | `NEXT_PUBLIC_WS_URL` (required, origin only)              | `wss://avto05.ru`; socket.io path is `/ws` |
| `web`   | `NEXT_PUBLIC_SITE_URL` (required)                         | `https://avto05.ru`                        |
| `web`   | `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`, `NEXT_PUBLIC_POSTHOG_KEY` | empty = analytics disabled                 |
| `web`   | `NEXT_PUBLIC_POSTHOG_HOST`                                | `https://eu.posthog.com`                   |
| `admin` | `ADMIN_API_URL` → `NEXT_PUBLIC_API_URL`                   | `http://api:4000/v1` (compose network)     |

Admin calls the API only server-side, so it defaults to the compose network.
nginx must proxy `/ws/` to the API with `Upgrade`/`Connection` headers in
addition to `/api/v1`.

Карта объявления: публичная карточка использует iframe `yandex.ru/map-widget`
и **не требует API-ключа**. `YANDEX_MAPS_API_KEY` (JavaScript API 2.1) — это
runtime-env web-сервиса, а не build-arg: при его наличии в форме подачи
появляется выбор точки на карте, без ключа кнопка скрыта и форма работает
как раньше. В кабинете разработчика Яндекс.Карт (developer.tech.yandex.ru)
у ключа нужно указать домены сайта; бесплатная версия имеет суточные лимиты
запросов. Публичные карточки лимит не расходуют — ключ грузится только по
кнопке в форме.

### Runtime environment

`api`, `worker` and `migrate` read `.env.prod` via `env_file`. Inside the
compose network use service names: `DATABASE_URL=postgresql://…@postgres:5432/…`,
`REDIS_URL=redis://:<REDIS_PASSWORD>@redis:6379`. Compose sets `MEILI_HOST` and
forces `WORKER_INLINE=0` on `api`, so queues are consumed only by `worker`.
`S3_ENDPOINT` also signs presigned browser uploads: it must be reachable from
the browser and from the containers, served at the root of its own host with
the original `Host` header (a path prefix breaks the SigV4 signature).
`S3_PUBLIC_BASE_URL` builds public photo URLs. Set a unique
`ADMIN_SESSION_SECRET` in `.env.prod`. It is not used yet: the admin session
cookie is unsigned base64 JSON with the user's API tokens, so its `role` only
gates admin pages, while data access still depends on the API checking the
token.

NPM runs in a separate LXC and reaches the app over LAN, so `web` 3000 is
published on the LXC interface. API, admin and MinIO stay loopback-only:
`api` 4000, `admin` 3001, MinIO 9000. Override ports with `API_HOST_PORT`,
`WEB_HOST_PORT`, `ADMIN_HOST_PORT`, `MINIO_HOST_PORT` when a port is taken on
the host (for example by the systemd API during cut-over). Postgres, Redis,
Meilisearch and the worker are not published.

### Media access

`minio-init` creates the bucket and applies
`infra/minio/public-read-policy.json` with the bucket name substituted.
Anonymous clients get `s3:GetObject` only on processed photo variants
(`listings/*/photos/*/*`) and avatars (`users/*/avatar/*`). Originals
`listings/{id}/photos/{ulid}.jpg` (EXIF/GPS), `-blurred.jpg` copies and bucket
listing stay private, so a new photo becomes public only after the worker has
produced its variants.

The browser never reaches MinIO directly. `S3_PUBLIC_BASE_URL` is
`https://avto05.ru/media`; Next rewrites `/media/*` to
`MEDIA_INTERNAL_URL` (default `http://minio:9000/avto05-media`). Web uploads go
through `POST /listings/:id/photos/upload` because a presigned URL generated
inside the compose network points at `minio:9000`.

### Migrations

The one-shot `migrate` service runs `prisma migrate deploy` from the `api`
image. `api` and `worker` start only after it exits with code 0, so a failed
migration keeps the new code off an incompatible schema. It applies only pending
migrations and stays `Exited (0)` afterwards. It is a separate service rather
than part of the API entrypoint, so API restarts or extra replicas never race on
migrations. Back up the database before `up` when a release contains new
migrations.

```bash
docker compose -f infra/compose/prod.yml --env-file .env.prod run --rm migrate ./node_modules/.bin/prisma migrate status
docker compose -f infra/compose/prod.yml --env-file .env.prod run --rm migrate
```

Каталог марок/моделей/поколений живёт отдельно от миграций. Если селект
«Поколение» пуст, значит в БД не загружен `generations.csv` — выполните
`pnpm --filter @avto05/db import:catalog` (идемпотентно) или сверьте
`select count(*) from "Generation"`.

Обновление каталога на проде (данные лежат в `packages/db/data/*.csv`):

```bash
# 0) локально: проверка датасета
pnpm --filter @avto05/db validate:catalog

# 1) на сервере: синхронизировать packages/db/data и примонтировать её в контейнер
#    (иначе импорт прочитает CSV из образа, а не с диска)
cd /opt/avto05
docker compose -f infra/compose/prod.yml --env-file .env.prod run --rm --no-deps \
  -v /opt/avto05/packages/db/data:/repo/packages/db/data \
  migrate sh -c "cd /repo/packages/db && ./node_modules/.bin/tsx scripts/import-catalog.ts"

# 2) проверить
docker exec avto05-postgres psql "$DBURL" -tAc 'select count(*) from "Generation"'
```

Поколения для 335 моделей, которых не было в исходном датасете, добавлены
скриптом `packages/db/scripts/fetch-wiki-generations.mjs` (источник —
en.wikipedia, поле `source_url` у моделей; скрипт по умолчанию dry-run,
`--write` — дописать, `--refresh` — перекачать wikitext). Осталось 24 модели
без поколений: у них нет однозначной страницы/раздела (нейплейты, семейства
кузовов) — список в отчёте скрипта.

На Windows скрипт `import-catalog.ts` теперь корректно определяет запуск
(`pathToFileURL` вместо ручной склейки `file://`), но `DATABASE_URL` в него
нужно передать явно: `$env:DATABASE_URL=...` (в проде он приходит из
`env_file` контейнера).

### Комплектации иномарок (autohome-trims.json)

Данные закоммичены в `packages/db/data/autohome-trims.json` (28 брендов /
164 модели / 1145 комплектаций, источник — swoiow/autohome, Apache-2.0).
Импорт в БД не входит в деплой — выполняется отдельно и идемпотентно:

```bash
cd /opt/avto05
docker compose -f infra/compose/prod.yml --env-file .env.prod run --rm --no-deps \
  --entrypoint sh migrate -c "cd /repo/packages/db && node scripts/fetch-autohome-trims.mjs --import"

# после любого импорта данных (не через админку) сбросить кеш каталога:
docker exec avto05-redis redis-cli --scan --pattern "catalog:*" \
  | xargs -r docker exec -i avto05-redis redis-cli unlink
```

Перегенерация JSON (если обновился датасет): `pnpm --filter @avto05/db fetch:autohome-trims`
(скачивает swoiow/autohome в `.cache/`, парсит, матчит и пишет JSON + отчёт).
Ручное добавление комплектаций/поколений — в админке: раздел «Каталог» → бренд →
модель → поколение.

## Production infrastructure

Avto05 runs on Proxmox VE at 192.168.88.222 across two LXC containers:

- **LXC 120** (192.168.88.50) — Nginx Proxy Manager, forwards external traffic to internal services
  - Web UI: http://192.168.88.50:81/nginx/proxy
  - Created: 2026-05-13
  - Routes: external → http://192.168.88.55:3000 (web), external → http://192.168.88.55:4000 (api)

- **LXC 155** (192.168.88.55) — Application container
  - Docker compose stack: api, worker, web, admin, postgres, redis, meilisearch, minio
  - Project path: `/opt/avto05/`
  - web :3000 и api :4000 опубликованы на LAN-интерфейсе LXC (их забирает NPM в LXC 120);
    admin :3001, minio :9000 — только 127.0.0.1. Postgres/redis/meili/worker не публикуются.
  - Access via Proxmox: `pct exec 155 -- bash -c 'command'`

The public domain points to a static IP that routes through NPM in LXC 120, which proxies to the compose stack in LXC 155.

## Штатный деплой: `pnpm deploy:prod`

Релиз выкатывается одной командой из корня репозитория:

```bash
pnpm deploy:prod                      # деплой закоммиченного HEAD
pnpm deploy:prod -- -SkipChecks       # без предварительного typecheck
pnpm deploy:prod -- -AllowDirty       # разрешить грязное дерево (деплоится HEAD)
```

Что делает оркестратор ([scripts/deploy-prod.ps1](scripts/deploy-prod.ps1)) и
серверная часть ([scripts/prod-deploy.sh](scripts/prod-deploy.sh)) — см.
[docs/DEPLOY.md](DEPLOY.md): чек-лист, проверка версий и откат.

Главное: **деплоится только закоммиченный HEAD**, все сервисы
(api/worker/web/admin) собираются из одного коммита, в образы проставляется
label `org.opencontainers.image.revision=<commit>`, а сервер после запуска
сверяет `/api/v1/health.version` и labels всех контейнеров с этим коммитом —
поэтому «прод из разных версий» больше не соберётся. Текущий релиз:
`/opt/avto05/RELEASE` (+ история в `/opt/avto05.releases.log`).

## Ручная процедура и откат (историческая, 2026-11-07)

Прод — LXC 155 (`192.168.88.55`), каталог `/opt/avto05`, не git-чекаут: дерево
синхронизируется архивом. Ниже — процедура, которой выкатывался релиз 2026-11-07
(api, worker, web, admin + 2 миграции).

### Обязательные условия сети

NPM (LXC 120) проксирует `/api/*` и `/ws` на `192.168.88.55:4000`, а сайт — на
`192.168.88.55:3000`. Поэтому порты **api и web публикуются на интерфейсе
контейнера**, а не на loopback:

```yaml
api:  ports: ['${API_HOST_PORT:-4000}:4000']   # 127.0.0.1 ломает nginx -> 502
web:  ports: ['${WEB_HOST_PORT:-3000}:3000']
```

`admin` остаётся на `127.0.0.1:3001` (проверять изнутри LXC:
`docker exec avto05-admin node -e "fetch('http://127.0.0.1:3001/login')..." `).
MinIO — loopback, наружу отдаётся через rewrite `/media/*` в web.

### Процедура

1. **Бэкап.** Дамп БД (через `DATABASE_URL` без query-параметров, т.к. `pg_dump`
   не понимает `?schema=`):

   ```bash
   cd /opt/avto05
   DBURL=$(grep -E '^DATABASE_URL=' .env.prod | head -1 | cut -d= -f2- | cut -d? -f1)
   docker exec avto05-postgres pg_dump "$DBURL" | gzip > /opt/backups/pg-$(date +%Y%m%d-%H%M)-predeploy.sql.gz
   cp .env.prod /opt/backups/env.prod-$(date +%Y%m%d)
   ```

2. **Теги отката.** `docker tag avto05/{api,worker,web,admin}:latest ...:rollback-<TS>`.
   Для тяжёлых образов при нехватке места rollback можно выгрузить на хост:
   `pct exec 155 -- docker save IMAGE | gzip > /root/avto05-backups/IMAGE.tar.gz`
   (на хосте Proxmox 45+ ГБ свободно, в LXC — всего 20 ГБ).

3. **Дерево.** Собрать tar без `node_modules/.next/.git/.env*/models/*.onnx/design-lab`,
   `pct push 155` → распаковать в новый каталог `/opt/avto05.staging`,
   скопировать туда `.env.prod` (`chmod 600`). Не распаковывать поверх старого
   дерева: удалённые в репо файлы (например `app/sitemap.ts`) иначе остаются и
   конфликтуют с новыми роутами.

4. **Сборка.** `docker compose -f infra/compose/prod.yml --env-file .env.prod build api worker web admin`
   **последовательно** (4 ядра / 4 ГБ RAM). Нужно ~3 ГБ свободного места на LXC:
   перед сборкой `docker builder prune -f` и удалить устаревшие rollback-образы.
   api/worker тянут Prisma-движки из `binaries.prisma.sh` — при ECONNRESET повторить.

5. **Cutover.** Остановить только заменяемые сервисы, поменять каталоги, применить миграции:

   ```bash
   cd /opt/avto05 && docker compose ... stop api worker web
   mv /opt/avto05 /opt/avto05.prev-<DATE> && mv /opt/avto05.staging /opt/avto05
   cd /opt/avto05
   docker compose -f infra/compose/prod.yml --env-file .env.prod run --rm migrate
   docker compose -f infra/compose/prod.yml --env-file .env.prod up -d --no-deps api worker web admin
   ```

   `migrate` может пересоздать контейнер postgres (смена compose-конфига) — данные
   в именованном томе, простой ~30 с.

6. **Поиск.** Индекс Meilisearch обновляется отдельно (иначе новые поля промо/ранга
   не работают):

   ```bash
   docker compose ... run --rm --no-deps worker node --import @swc-node/register/esm-register scripts/setup-meili-index.ts
   docker compose ... run --rm --no-deps worker node --import @swc-node/register/esm-register scripts/backfill-meili.ts
   ```

7. **Проверка.** `/api/v1/health`, `/api/v1/ready` → 200; `/` 200; контракт
   `GET /api/v1/listings` отдаёт `promotions[]` (legacy `promotionType` удалён);
   карточка объявления: iframe `yandex.ru/map-widget` с `ll/pt` при координатах,
   иначе `text=<адрес, город, регион>`; бейджи `promo-badge--top/hot` в HTML.

### Откат

- Код: пересоздать контейнеры из rollback-тегов:
  `docker tag avto05/api:rollback-<TS> avto05/api:latest` (и так для остальных) →
  `docker compose ... up -d --no-deps --force-recreate api worker web admin`.
- Дерево: `mv /opt/avto05.prev-<DATE>` обратно.
- БД: миграция `listing_promotions` удаляет legacy-колонки — откат кода ниже неё
  требует восстановления дампа (или ручного `ALTER TABLE ... ADD COLUMN`).
  Поэтому миграции применяются только вместе с новым кодом.

## Мониторинг (watchdog)

В compose есть сервис `monitor` (`infra/monitoring/`) — лёгкий Node-контейнер
(avto05/monitor), который раз в `MONITOR_INTERVAL_MS` (по умолчанию 2 минуты)
проверяет:

- публичные страницы через nginx (`/`, `/api/v1/health`, `/api/v1/ready`,
  `/sitemap.xml`, `/api/v1/catalog/brands`);
- внутренние сервисы compose-сети (api, worker, web, admin, meilisearch, minio);
- TLS-сертификат `avto05.ru` (предупреждение за `MONITOR_TLS_WARN_DAYS` дней);
- заполнение диска контейнера (пороги `MONITOR_DISK_WARN_PCT`/`MONITOR_DISK_FAIL_PCT`).

При падении шлёт письмо через SMTP-релей (`SMTP_*` из `.env.prod`) на
`MONITOR_ALERT_EMAIL`; повтор раз в `MONITOR_REPEAT_MS`, после восстановления —
письмо RECOVERED. Диск/TLS предупреждают не чаще раза в сутки.

Проверка на живой системе:

```bash
cd /opt/avto05
docker compose -f infra/compose/prod.yml --env-file .env.prod logs -f monitor
# тестовое письмо:
docker compose -f infra/compose/prod.yml --env.prod run --rm --no-deps monitor node watchdog.mjs --self-test
# один цикл проверок без письма:
docker compose -f infra/compose/prod.yml --env.prod run --rm --no-deps monitor node watchdog.mjs --once
```

Ограничения: watchdog проверяет доступность и ресурсы, но не собирает ошибки
приложения. Для трекинга ошибок нужен Sentry (`SENTRY_DSN` в `.env.example`
зарезервирован) или self-hosted вариант; для продуктовой аналитики — ключи
PostHog/Plausible. Без ключей соответствующие модули работают как no-op.

ЛВМ-том тонкого пула Proxmox переподписан (sum of thin volumes > VG). При
расширении дисков следите за `pvesm status` / `lvs` и держите
`thin_pool_autoextend_threshold` < 100 в `/etc/lvm/lvm.conf`.