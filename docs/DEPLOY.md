# Деплой на прод

Прод — Proxmox LXC 155 (`192.168.88.55`, путь `/opt/avto05`), наружу — через
NPM в LXC 120. Одна команда:

```bash
pnpm deploy:prod                       # деплой закоммиченного HEAD
pnpm deploy:prod -- -SkipChecks        # без typecheck/validate перед деплоем
pnpm deploy:prod -- -AllowDirty        # разрешить грязное дерево (деплоится HEAD)
pnpm deploy:prod -- -SkipMeili         # не переиндексировать Meilisearch
```

Требования: Windows + `powershell` (5.1+), `git`, `scp`/`ssh`, SSH-ключ Proxmox
(по умолчанию `%USERPROFILE%\.ssh\proxmox_key`; переопределить —
`AVTO05_PROD_SSH_KEY`, хост — `AVTO05_PROD_HOST`, пользователь — `AVTO05_PROD_USER`
(по умолчанию `root`), LXC — параметр `-LxcId`).

## Что делает скрипт

Локально ([scripts/deploy-prod.ps1](scripts/deploy-prod.ps1)):
1. проверяет, что рабочее дерево закоммичено (иначе отказ; `-AllowDirty` — деплой HEAD);
2. гоняет `pnpm typecheck` и `validate:catalog` (если не `-SkipChecks`);
3. пакует **HEAD** через `git archive` (без `.git`, `node_modules`, `.env`);
4. заливает архив на Proxmox-хост → `pct push` в LXC → staging-дерево;
5. запускает серверный скрипт detached и стримит лог;
6. проверяет публичный `https://avto05.ru/api/v1/health` — `version` должен
   совпадать с задеплоенным коммитом.

На LXC ([scripts/prod-deploy.sh](scripts/prod-deploy.sh)):
1. preflight: staging, `.env.prod`, docker, свободное место ≥ 6 ГБ;
2. бэкап: дамп БД в `/opt/backups/pg-<ts>-predeploy.sql.gz`, копия `.env.prod`,
   теги `rollback-<ts>` на текущие образы;
3. сборка `api worker web admin monitor` с `APP_VERSION=<commit>`,
   `BUILD_TIME=<ts>` (label `org.opencontainers.image.revision`);
4. атомарная подмена дерева `/opt/avto05` → `/opt/avto05.prev-<ts>`;
5. `prisma migrate deploy`;
6. `up -d` + ожидание healthcheck (api/worker/web/admin), затем monitor;
7. Meilisearch: `setup-meili-index` + `backfill-meili`;
8. смоук: HTTP 200 (api /health, /ready, web, admin), `health.version == commit`,
   image labels всех контейнеров `== commit`, `/health` воркера;
9. очистка docker (dangling-образы, build cache > 2 ГБ, старые rollback-теги —
   оставляются два последних релиза);
10. `RELEASE`-файл + запись в `/opt/avto05.releases.log`.

Логи: `/opt/avto05.deploy.log` (оркестрация) и `/var/log/avto05-build.log`
(сборка/миграции/meili) на LXC 155.

## Чек-лист перед деплоем

- [ ] Все изменения закоммичены, HEAD — то, что нужно выкатить.
- [ ] `pnpm typecheck` зелёный (скрипт проверит сам, если не `-SkipChecks`).
- [ ] На LXC ≥ 6 ГБ свободно: `pct exec 155 -- df -h /`
      (если меньше: `docker builder prune -f`, `docker image prune -f`).
- [ ] Изменения схемы БД/контрактов отражены в `docs/`; для несовместимых
      миграций понимаешь план отката (автоматический откат БД не делается).
- [ ] Понимаешь, кого/что затронет минутный рестарт api/worker/web.

## Чек-лист после деплоя (скрипт делает автоматически, но проверь глазами)

- [ ] Скрипт напечатал `DEPLOY_OK` и `RELEASE` с вашим commit.
- [ ] `curl -s https://avto05.ru/api/v1/health` — `version` = commit.
- [ ] `https://avto05.ru/`, `/search`, `/listing/<id>` открываются (Ctrl+F5).
- [ ] `https://avto05.ru/api/v1/ready` — `status: ready`.
- [ ] В админке/кабинете нет ошибок в консоли (по возможности).
- [ ] Монитор жив: `pct exec 155 -- docker logs --tail 5 avto05-monitor`.

## Откат

**Автоматически:** серверный скрипт при любой ошибке после подмены дерева
возвращает `/opt/avto05.prev-<ts>` и перевешивает теги `rollback-<ts>` на
`latest`, после чего поднимает контейнеры. БД автоматически **не**
откатывается — если миграция несовместима, восстанови дамп
`/opt/backups/pg-<ts>-predeploy.sql.gz`.

**Вручную (код):**
```bash
pct exec 155 -- bash -lc 'cat /opt/avto05/RELEASE'      # что откатывать
# rollback_tag=rollback-<ts> из RELEASE-файла:
pct exec 155 -- bash -lc 'for s in api worker web admin monitor; do \
  docker tag avto05/$s:rollback-<ts> avto05/$s:latest; done'
pct exec 155 -- bash -lc 'cd /opt/avto05 && docker compose -f infra/compose/prod.yml \
  --env-file .env.prod up -d --no-deps api worker web admin monitor'
```
Дерево можно вернуть: `mv /opt/avto05 /opt/avto05.failed-<...>; mv /opt/avto05.prev-<ts> /opt/avto05`.

## Частые проблемы

| Симптом | Что делать |
| --- | --- |
| `рабочее дерево грязное` | закоммить или `-AllowDirty` (деплой HEAD) |
| `нет SSH до ...` | проверить ключ/`AVTO05_PROD_SSH_KEY`, доступ root@192.168.88.222 |
| `мало места` | `docker builder prune -f && docker image prune -f` на LXC |
| `сборка <svc> упала` | `/var/log/avto05-build.log`; локально повторить `pnpm build` |
| `миграции не применились` | лог, `prisma migrate status`; чинить миграцию, дамп БД уже снят |
| `версия API не совпадает` | значит контейнер не пересоздался/старый образ; смотреть `docker ps`, пересоздать `up -d --force-recreate` |
| таймаут 45 мин | смотреть `/opt/avto05.deploy.log`; деплой мог продолжиться на сервере |

## Что гарантирует отсутствие «прода из разных версий»

1. Собирается и выкатывается ровно один git-коммит (архив HEAD).
2. Все образы получают label с этим коммитом.
3. Сервер после старта сверяет `health.version` и labels всех контейнеров;
   при расхождении — откат.
4. `RELEASE`-файл фиксирует commit/время/образы; при следующем деплое видно,
   что было до него.
5. `docker compose up -d` без `--no-deps` не используется частично: сервисы
   всегда пересоздаются вместе.