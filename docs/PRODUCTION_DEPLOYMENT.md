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

Before switching traffic, create a dated backup of the current release and
environment file, run `docker compose -f infra/compose/prod.yml config`, then
build and start `api`, `worker`, and `web`. Verify `/api/v1/health`,
`/api/v1/ready`, `https://avto05.ru`, and one registration email before
removing the previous release.
