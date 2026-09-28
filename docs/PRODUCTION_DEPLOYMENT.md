# Production deployment

Avto05 runs as two application processes: the Next.js web service on port 3000
and the NestJS API on port 4000. The public reverse proxy keeps the API under
`/api/v1` and forwards it to the API service; the browser must never use a
localhost API URL.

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

Published ports bind to `127.0.0.1` only, nginx is the single public entry:
`api` 4000, `web` 3000, `admin` 3001, MinIO 9000. Override them with
`API_HOST_PORT`, `WEB_HOST_PORT`, `ADMIN_HOST_PORT`, `MINIO_HOST_PORT` when a
port is taken on the host (for example by the systemd API during cut-over).
Postgres, Redis, Meilisearch and the worker are not published.

### Media access

`minio-init` creates the bucket and applies
`infra/minio/public-read-policy.json` with the bucket name substituted.
Anonymous clients get `s3:GetObject` only on processed photo variants
(`listings/*/photos/*/*`) and avatars (`users/*/avatar/*`). Originals
`listings/{id}/photos/{ulid}.jpg` (EXIF/GPS), `-blurred.jpg` copies and bucket
listing stay private, so a new photo becomes public only after the worker has
produced its variants.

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
