import { z } from 'zod';

const NodeEnv = z.enum(['development', 'test', 'production']).default('development');

const Duration = z
  .string()
  .regex(/^\d+(s|m|h|d)$/, 'Ожидается формат вида "15m", "30d".');

const NonEmpty = z.string().min(1);

// Пороги rate-limit в development мягче прод-значений: иначе ручные проверки и
// e2e упираются в 5/час на register/login/submit и требуют чистить Redis.
// Явно заданная переменная перекрывает оба дефолта — в том числе в dev.
const relaxedDefaults = process.env.NODE_ENV !== 'production';

function throttleLimit(prod: number, dev: number) {
  return z.coerce.number().int().positive().default(relaxedDefaults ? dev : prod);
}

const envSchema = z
  .object({
    NODE_ENV: NodeEnv,
    LOG_LEVEL: z.string().default('info'),
    PORT: z.coerce.number().int().positive().default(4000),
    HOST: z.string().default('0.0.0.0'),
    CORS_ORIGIN: z.string().optional(),

    DATABASE_URL: NonEmpty,
    REDIS_URL: NonEmpty.default('redis://localhost:6379'),

    JWT_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_ACCESS_TTL: Duration.default('15m'),
    JWT_REFRESH_TTL: Duration.default('30d'),

    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_SECURE: z
      .union([z.literal('true'), z.literal('false')])
      .default('false')
      .transform((v) => v === 'true'),
    // Если relay ходит по IP, сертификат всё равно выписан на mail.3k.su.
    // Без servername Node проверяет IP и рвёт STARTTLS.
    SMTP_TLS_SERVERNAME: z.string().optional(),
    SMTP_FROM: z.string().default('Avto05 <avto05@3k.su>'),

    UNISENDER_GO_API_KEY: z.string().optional().default(''),
    UNISENDER_GO_API_URL: z
      .string()
      .url()
      .default('https://go1.unisender.ru/ru/transactional/api/v1'),

    AUTH_CAPTCHA_SECRET: z.string().min(32).default('dev-auth-captcha-secret-change-me-32'),
    BILLING_ENABLED: z
      .union([z.literal('0'), z.literal('1')])
      .default('0')
      .transform((v) => v === '1'),

    GREEN_API_HOST: z.string().url().default('http://localhost:3030'),
    GREEN_API_INSTANCE_ID: z.string().default('mock-instance'),
    GREEN_API_TOKEN: z.string().default('mock-token'),
    GREEN_API_BACKUP_INSTANCE_ID: z.string().optional().default(''),
    GREEN_API_BACKUP_TOKEN: z.string().optional().default(''),
    GREEN_API_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),

    PHONE_OTP_PEPPER: z.string().min(8).default('dev-phone-otp-pepper-change-me'),
    PHONE_OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),
    PHONE_OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    PHONE_OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),

    NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),

    WEB_ORIGINS: z
      .string()
      .default('http://localhost:3000,http://127.0.0.1:3000')
      .transform((v) =>
        v
          .split(',')
          .map((s) => s.trim().toLowerCase().replace(/\/$/, ''))
          .filter(Boolean),
      ),

    THROTTLE_TRUST_PROXY: z
      .union([z.literal('0'), z.literal('1')])
      .default('0')
      .transform((v) => v === '1'),

    // [throttle] Лимиты @Throttle-декораторов (см. common/throttle/rate-limit.ts,
    // TTL окон там же). Прод-значения по умолчанию; каждое перекрывается env.
    THROTTLE_DEFAULT_LIMIT: throttleLimit(600, 6000),
    LISTING_CREATE_LIMIT: throttleLimit(30, 300),
    LISTING_SUBMIT_LIMIT: throttleLimit(5, 50),
    LISTING_CONTACT_REVEAL_LIMIT: throttleLimit(30, 300),
    REVIEW_CREATE_LIMIT: throttleLimit(5, 50),
    REVIEW_REPLY_LIMIT: throttleLimit(30, 300),
    REPORT_CREATE_LIMIT: throttleLimit(10, 100),
    CONVERSATION_MESSAGE_LIMIT: throttleLimit(60, 600),
    VEHICLE_REPORT_LIMIT: throttleLimit(10, 100),
    GIBDD_LIMIT: throttleLimit(30, 300),
    VIN_OCR_LIMIT: throttleLimit(30, 300),
    BILLING_LIMIT: throttleLimit(30, 300),

    // [mfa] Ключ шифрования TOTP-секретов (AES-256-GCM). В production — обязателен
    // и не должен содержать 'change-me' (проверяется в superRefine ниже).
    MFA_SECRET_KEY: z.string().min(32).default('dev-mfa-secret-change-me-32-chars!!'),

    // [throttle] AuthRateLimiterService.Scopes — лимиты на IP, окно 1 час.
    // Email/day-счётчики остаются фиксированными: они не мешают e2e (каждый
    // прогон регистрирует уникальный адрес) и защищают от перебора по identity.
    AUTH_REGISTER_LIMIT: throttleLimit(5, 100),
    AUTH_LOGIN_LIMIT: throttleLimit(5, 100),
    AUTH_FORGOT_LIMIT: throttleLimit(5, 100),
    AUTH_RESEND_LIMIT: throttleLimit(5, 100),
    AUTH_EMAIL_CHANGE_LIMIT: throttleLimit(5, 100),
    AUTH_AVATAR_UPLOAD_LIMIT: throttleLimit(30, 300),
    AUTH_PHONE_VERIFY_LIMIT: throttleLimit(20, 200),
    // Попытки ввода кода MFA (окно 5 минут, см. auth-rate-limiter.service.ts).
    AUTH_MFA_LIMIT: throttleLimit(20, 200),

    S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
    S3_REGION: z.string().default('us-east-1'),
    S3_ACCESS_KEY: NonEmpty.default('avto05minio'),
    S3_SECRET_KEY: NonEmpty.default('avto05minio-secret'),
    S3_BUCKET: NonEmpty.default('avto05-media'),
    S3_FORCE_PATH_STYLE: z
      .union([z.literal('true'), z.literal('false')])
      .default('true')
      .transform((v) => v === 'true'),
    S3_PUBLIC_BASE_URL: z.string().url().optional(),

    LISTING_PHOTO_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
    LISTING_PHOTO_PRESIGN_TTL_SECONDS: z.coerce.number().int().positive().default(600),
    // [throttle] Используется и в @Throttle (presign), и как бизнес-порог.
    LISTING_PHOTO_PRESIGN_PER_HOUR: throttleLimit(60, 600),
    LISTING_PHOTO_DHASH_DUP_THRESHOLD: z.coerce.number().int().min(0).max(64).default(4),
    LISTING_EXPIRY_DAYS: z.coerce.number().int().min(1).max(365).default(60),

    AVATAR_MAX_BYTES: z.coerce.number().int().positive().default(2 * 1024 * 1024),
    AVATAR_PRESIGN_TTL_SECONDS: z.coerce.number().int().positive().default(300),
    // [throttle] Используется AuthRateLimiterService ('avatar-upload-url').
    AVATAR_PRESIGN_PER_HOUR: throttleLimit(10, 100),

    WORKER_INLINE: z
      .union([z.literal('0'), z.literal('1')])
      .default('1')
      .transform((v) => v === '1'),

    // [track-I] Премодерация отзывов: 1 = новый Review создаётся в PENDING
    // и попадает в /mod/reviews, 0 = сразу APPROVED. Источник правды временный,
    // см. HANDOVER-track-I.md (deviation на AdminConfig.moderation.reviewsRequireApproval).
    REVIEWS_REQUIRE_APPROVAL: z
      .union([z.literal('0'), z.literal('1')])
      .default('1')
      .transform((v) => v === '1'),

    // [track-G]
    CHAT_MESSAGES_BEFORE_REPLY: z.coerce.number().int().min(1).max(50).default(3),
    CHAT_IDEMPOTENCY_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),

    // [track-J] Биллинг (ЮKassa). В dev можно оставить пустыми — тогда
    // YookassaService.createPayment отдаёт mock paymentUrl, а validateSignature
    // без YOOKASSA_WEBHOOK_SECRET всегда возвращает false (webhook 401).
    YOOKASSA_SHOP_ID: z.string().optional().default(''),
    YOOKASSA_SECRET_KEY: z.string().optional().default(''),
    YOOKASSA_WEBHOOK_SECRET: z.string().optional().default(''),

    // [track-K] Anti-fraud thresholds. Воркер читает свой набор отдельно
    // (apps/worker/src/processors/antifraud/config.ts); здесь декларируем
    // те же ENV, чтобы api-сторона валидировала их при старте и они
    // оставались видимыми в OpenAPI/Swagger диагностике.
    PHASH_DUPLICATE_THRESHOLD: z.coerce.number().int().min(0).max(64).default(8),
    FRAUD_TEXT_SIMHASH_THRESHOLD: z.coerce.number().int().min(0).max(64).default(8),
    FRAUD_TEXT_MIN_LENGTH: z.coerce.number().int().min(20).max(2000).default(80),
    FRAUD_SCORE_THRESHOLD: z.coerce.number().int().min(0).max(100).default(60),
    FRAUD_NEW_USER_HOURS: z.coerce.number().int().min(1).max(168).default(24),

    // [track-Q3] PostHog product analytics (cloud). Пустой ключ — сервис no-op.
    POSTHOG_SERVER_KEY: z.string().optional().default(''),
    POSTHOG_HOST: z.string().url().default('https://eu.posthog.com'),

    // [track-O5] VIN OCR.
    VIN_OCR_LANG: z.string().default('eng'),
    VIN_OCR_CACHE_TTL_SEC: z.coerce.number().int().positive().default(3600),

    // [track-H] Web Push VAPID. Публичный ключ отдаётся клиенту
    // (GET /v1/notifications/web-push/public-key); приватный нужен только
    // worker'у, но декларируем его здесь, чтобы контракт env был единым.
    // Legacy-имена WEB_PUSH_VAPID_* поддерживаем для уже настроенных .env.
    VAPID_PUBLIC_KEY: z.string().optional().default(''),
    VAPID_PRIVATE_KEY: z.string().optional().default(''),
    VAPID_SUBJECT: z.string().default('mailto:avto05@3k.su'),
    WEB_PUSH_VAPID_PUBLIC: z.string().optional().default(''),
    WEB_PUSH_VAPID_PRIVATE: z.string().optional().default(''),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (env.AUTH_CAPTCHA_SECRET.includes('change-me')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_CAPTCHA_SECRET'],
          message: 'AUTH_CAPTCHA_SECRET должен быть заменён в production.',
        });
      }
      const smtpConfigured =
        env.SMTP_HOST !== 'localhost' &&
        env.SMTP_HOST !== '127.0.0.1' &&
        env.SMTP_PORT >= 1 &&
        Boolean(env.SMTP_FROM);
      if (!env.UNISENDER_GO_API_KEY && !smtpConfigured) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['UNISENDER_GO_API_KEY'],
          message: 'В production настройте UNISENDER_GO_API_KEY или внешний SMTP relay.',
        });
      }
      if (env.JWT_SECRET === env.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_SECRET и JWT_REFRESH_SECRET должны различаться.',
        });
      }
      if (/dev-jwt-secret/.test(env.JWT_SECRET) || /dev-jwt-refresh-secret/.test(env.JWT_REFRESH_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'Дефолтные dev-секреты JWT недопустимы в production.',
        });
      }
      if (/dev-phone-otp-pepper/.test(env.PHONE_OTP_PEPPER)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PHONE_OTP_PEPPER'],
          message: 'Дефолтный PHONE_OTP_PEPPER недопустим в production.',
        });
      }
      if (env.MFA_SECRET_KEY.includes('change-me')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MFA_SECRET_KEY'],
          message: 'MFA_SECRET_KEY должен быть заменён в production.',
        });
      }
      // [track-J] В production все три YOOKASSA_* обязательны.
      if (env.BILLING_ENABLED && !env.YOOKASSA_SHOP_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['YOOKASSA_SHOP_ID'],
          message: 'YOOKASSA_SHOP_ID обязателен в production.',
        });
      }
      if (env.BILLING_ENABLED && !env.YOOKASSA_SECRET_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['YOOKASSA_SECRET_KEY'],
          message: 'YOOKASSA_SECRET_KEY обязателен в production.',
        });
      }
      if (env.BILLING_ENABLED && !env.YOOKASSA_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['YOOKASSA_WEBHOOK_SECRET'],
          message: 'YOOKASSA_WEBHOOK_SECRET обязателен в production.',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | undefined;

export function loadEnv(): AppEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Невалидные переменные окружения:\n${formatted}`);
  }
  cached = parsed.data;
  return cached;
}

export function isProd(env: AppEnv): boolean {
  return env.NODE_ENV === 'production';
}
