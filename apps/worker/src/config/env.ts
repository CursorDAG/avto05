import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.string().default('info'),

  WORKER_PORT: z.coerce.number().int().positive().default(4100),
  WORKER_HOST: z.string().default('0.0.0.0'),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),

  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY: z.string().min(1).default('avto05minio'),
  S3_SECRET_KEY: z.string().min(1).default('avto05minio-secret'),
  S3_BUCKET: z.string().min(1).default('avto05-media'),
  S3_FORCE_PATH_STYLE: z
    .union([z.literal('true'), z.literal('false')])
    .default('true')
    .transform((v) => v === 'true'),
  S3_PUBLIC_BASE_URL: z.string().url().optional(),

  IMAGE_VARIANT_QUALITY_AVIF: z.coerce.number().int().min(1).max(100).default(55),
  IMAGE_VARIANT_QUALITY_WEBP: z.coerce.number().int().min(1).max(100).default(78),
  IMAGE_VARIANT_QUALITY_JPEG: z.coerce.number().int().min(1).max(100).default(82),

  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(4),

  LISTING_PHOTO_DHASH_DUP_THRESHOLD: z.coerce.number().int().min(0).max(64).default(4),
  LISTING_EXPIRY_DAYS: z.coerce.number().int().min(1).max(365).default(60),
});

export type WorkerEnv = z.infer<typeof envSchema>;

let cached: WorkerEnv | undefined;

export function loadEnv(): WorkerEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Невалидные переменные окружения worker:\n${formatted}`);
  }
  cached = parsed.data;
  return cached;
}
