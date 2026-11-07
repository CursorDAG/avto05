# Recovery — восстановление окружения после работы агентов

Этот документ актуален после завершения пакетов агентов W11–W14 (запчасти, разборки) и любых других треков, затрагивающих Docker-контейнеры или миграции Prisma. Если вы открыли проект и dev-серверы не запущены, вот два способа восстановить окружение.

## Способ 1: Double-click (один клик)

Запустите `RESTORE-DEV-ENV.cmd` двойным кликом из корня проекта. Скрипт:
1. Проверяет, что Docker Engine отвечает; при необходимости запускает Docker Desktop (ждёт до 3 минут).
2. Поднимает `docker compose -f infra/compose/dev.yml up -d` (postgres, redis, meilisearch, minio, mailhog, whatsapp-mock).
3. Ждёт готовности postgres (healthcheck в docker compose).
4. Загружает переменные из `.env` и запускает `prisma migrate deploy` (применяет неприменённые миграции, если есть).
5. Проверяет, что в БД есть данные (таблица User); если пусто — предлагает засеять: `pnpm --filter "@avto05/db" seed:dev`.
6. Запускает `prisma generate` (если dev-серверы ещё не работают) и удаляет временные `query_engine-*.tmp*` файлы.
7. Запускает `pnpm dev` в новом окне PowerShell (turbo собирает web:3000, admin:3001, api:4000, worker, mock-api).

Окно PowerShell с `pnpm dev` остаётся открытым — закрывайте его, когда закончите работу.

**Требование:** Docker Desktop установлен, `.env` существует (скопируйте `.env.example` при первом запуске).

**Примечание:** Если скрипт сообщает «dev-серверы уже работают — generate пропущен», значит порты 3000/3001/4000 заняты. Остановите старый `pnpm dev` и запустите скрипт снова, если вам нужна регенерация Prisma Client после изменений в `schema.prisma`.

## Способ 2: MCP-сервер (автономная работа агента)

MCP-сервер `scripts/dev-host-mcp.mjs` даёт агенту фиксированный набор команд для управления окружением (docker compose, prisma, pnpm dev) без доступа к произвольному shell. Это безопаснее и позволяет агенту самостоятельно восстанавливать окружение в следующих сессиях.

### Подключение

1. Откройте **Settings → Developer → Edit Config** в Claude Desktop.
2. Добавьте в секцию `mcpServers`:

```json
{
  "mcpServers": {
    "avto05-dev-host": {
      "command": "node",
      "args": ["D:\\www\\projects\\avto05.ru\\scripts\\dev-host-mcp.mjs"]
    }
  }
}
```

3. Перезапустите Claude Desktop.

**Требования:**
- `node` в PATH (системный, не nvm/fnm — GUI-процессы наследуют PATH из Windows, а не из bash-профилей).
- Windows-хост (скрипт пытается запустить `powershell.exe` для восстановления окружения; на Linux/macOS `env_up` упадёт с "command not found", но `status`/`logs` работают).

### Доступные инструменты

- **status** — состояние Docker Engine, контейнеры, порты dev-серверов (web:3000, admin:3001, api:4000), фоновые задачи, остаточные `*.tmp*` файлы Prisma.
- **env_up** — фоном запускает `RESTORE-DEV-ENV.ps1 -SkipDev`: стартует Docker Desktop (если нужно), docker compose up, ждёт postgres healthy, prisma migrate deploy, prisma generate. Прогресс отслеживайте через `logs job=env_up` (займёт до 4 минут при первом запуске Docker Desktop после перезагрузки).
- **dev_start** — запускает `pnpm dev` в фоне с логом в `%TEMP%\avto05-dev-host\dev.log`. Первая компиляция Next.js — 1–3 минуты, проверяйте статус через `status`.
- **dev_stop** — останавливает `pnpm dev` (всё дерево процессов). Нужно перед `prisma generate`, если меняли `schema.prisma`.
- **prisma** — action: `generate` | `migrate_status` | `migrate_deploy`. Загружает переменные из `.env`, запускает pnpm-скрипт для `@avto05/db`. `generate` требует остановленного dev (иначе EPERM на `query_engine-windows.dll.node`); `migrate_deploy` разрешён только при `DATABASE_URL` на localhost.
- **logs** — job: `env_up` | `dev`, lines: 1–500 (по умолчанию 80). Возвращает хвост лога фоновой задачи.

### Безопасность

MCP-сервер работает на Windows-хосте с полным доступом к файловой системе и процессам. Любая сессия агента с доступом к этому серверу может управлять Docker, запускать миграции и dev-серверы. **Не подключайте этот сервер в продакшн-конфигурацию или на машине с чувствительными данными вне проекта.**

Whitelist команд жёстко зашит в коде — произвольный shell недоступен.

## Ручное восстановление (если скрипты недоступны)

```powershell
# Проверьте Docker Desktop (GUI должен быть запущен)
docker info

# Поднимите контейнеры
docker compose -f infra/compose/dev.yml --env-file .env up -d

# Подождите готовности postgres (или проверьте: docker compose ps)
docker exec avto05-postgres pg_isready -U avto05 -d avto05

# Примените миграции
pnpm --filter "@avto05/db" migrate:deploy

# Регенерируйте Prisma Client
pnpm --filter "@avto05/db" generate

# Запустите dev-серверы
pnpm dev
```

Если в БД нет данных (таблицы пусты после миграций):
```powershell
pnpm --filter "@avto05/db" seed:dev
```

## Что сделали агенты (пакет W11–W14, 2026-05-11)

- **W11-parts-foundation:** миграция `20260511101033_w11_parts_foundation` — модели Part, PartImage, Brand.parts, Model.parts, Generation.parts.
- **W12-parts-api:** API endpoints `/api/parts` (CRUD + поиск), интеграция Meilisearch для индекса `parts`.
- **W13-parts-web-ui:** страницы `/parts`, `/parts/new`, `/parts/[id]` + компоненты форм, поиска, карточек.
- **W14-dealer-type:** поле `Listing.dealerType` (enum PRIVATE | DEALER | SCRAPYARD), UI-фильтр, админ-бэдж.

Все треки закоммичены (коммит `a1175fc` и позже). Prisma Client обновлён, но временные `*.tmp*` файлы остались из-за заблокированного `query_engine-windows.dll.node` работающими dev-серверами — скрипты восстановления удаляют их автоматически.

---

**Дата последнего обновления:** 2026-09-30  
**Автор документа:** Claude Opus 5.5 (оркестратор-агент avto05.ru)
