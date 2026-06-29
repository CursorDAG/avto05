import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.string().default('info'),
  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_API_BASE_URL: z.string().url().default('http://localhost:4000/v1'),
  TELEGRAM_BOT_BACKEND_SECRET: z.string().default('dev-tg-bot-secret-change-me'),
});

export type BotEnv = z.infer<typeof envSchema>;

let cached: BotEnv | undefined;

export function loadEnv(): BotEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Невалидные переменные окружения bot-telegram:\n${formatted}`);
  }
  cached = parsed.data;
  return cached;
}
