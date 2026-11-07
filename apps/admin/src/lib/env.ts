import { z } from 'zod';

const PublicEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url().default('http://localhost:4000/v1'),
  // Админка и сайт — разные приложения: из очереди модерации нужна ссылка
  // «открыть на сайте», а из кабинета на сайте — переход в админку.
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3100'),
});

const ServerEnvSchema = z.object({
  ADMIN_SESSION_COOKIE: z.string().default('avto05_admin_session'),
  ADMIN_SESSION_SECRET: z.string().min(32).default('dev-admin-session-secret-change-me-32-bytes-min'),
});

const publicParsed = PublicEnvSchema.safeParse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});
if (!publicParsed.success) {
  throw new Error(
    `Invalid public env for @avto05/admin:\n${JSON.stringify(publicParsed.error.flatten(), null, 2)}`,
  );
}

export const publicEnv = Object.freeze(publicParsed.data);

let cachedServerEnv: z.infer<typeof ServerEnvSchema> | null = null;

export function serverEnv() {
  if (cachedServerEnv) return cachedServerEnv;
  const parsed = ServerEnvSchema.safeParse({
    ADMIN_SESSION_COOKIE: process.env.ADMIN_SESSION_COOKIE,
    ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
  });
  if (!parsed.success) {
    throw new Error(
      `Invalid server env for @avto05/admin:\n${JSON.stringify(parsed.error.flatten(), null, 2)}`,
    );
  }
  cachedServerEnv = Object.freeze(parsed.data);
  return cachedServerEnv;
}
