# Antifraud module (track K)

См. `HANDOVER-track-K.md` и `docs/CHANGELOG-track-K.md` для контракта и файлов.

## Запуск

```bash
docker compose -f infra/compose/dev.yml --env-file .env up -d
pnpm --filter @avto05/db migrate:dev --name antifraud
pnpm dev
```

## ENV

См. блок `# ---- [track-K] Anti-fraud ----` в `.env.example`.

## Эндпоинты

- `GET /v1/admin/blacklist?type=&search=&cursor=&limit=`
- `POST /v1/admin/blacklist` `{ type, value, reason, expiresAt? }`
- `DELETE /v1/admin/blacklist/:id`
- `GET /v1/admin/fraud-reports?status=&type=&cursor=&limit=`
- `POST /v1/admin/fraud-reports/:id/resolve` `{ status: RESOLVED|DISMISSED, note? }`

Все защищены `AuthGuard('jwt') + RolesGuard('MODERATOR'|'ADMIN'|'SUPERADMIN')`.

## Очереди

- `antifraud-phash` — pHash (K1)
- `antifraud-text` — SimHash (K2)
- `antifraud-scoring` — scoring (K5)

JobId без двоеточий: `phash-<photoId>`, `text-<listingId>`, `scoring-<listingId>`.

## Тесты

```bash
pnpm --filter @avto05/api test                            # unit (simhash, scoring, phash threshold)
pnpm --filter @avto05/api test:integration -- antifraud-bootstrap
```
