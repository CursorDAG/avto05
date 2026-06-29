import fastifyCookie from '@fastify/cookie';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test, type TestingModule } from '@nestjs/testing';
import type { FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';

import { AppModule } from '../../../src/app.module.js';
import { QueueRegistry } from '../../../src/common/queue/queue.module.js';
import { REDIS } from '../../../src/common/redis/redis.module.js';
import { ENV } from '../../../src/config/config.module.js';
import type { AppEnv } from '../../../src/config/env.js';
import { MAILER_ADAPTER } from '../../../src/modules/mailer/mailer.module.js';
// [track-J] webhook-raw-body parser должен быть зарегистрирован одинаково
// в production main.ts и в тестовом инстансе — иначе integration-тест
// webhook'а упадёт на отсутствии req.rawBody.
import { registerWebhookRawBody } from '../../../src/modules/billing/webhook-raw-body.js';
import { PrismaService } from '../../../src/modules/prisma/prisma.service.js';
import { GreenApiService } from '../../../src/modules/verification/green-api.service.js';

import { TestMailbox, TestMailerAdapter } from './test-mailer.js';

export interface TestApp {
  app: NestFastifyApplication;
  fastify: FastifyInstance;
  prisma: PrismaService;
  mailbox: TestMailbox;
  greenApiSpy: { calls: Array<{ phone: string; message: string }>; failNext: boolean };
  env: AppEnv;
  close(): Promise<void>;
  resetDb(): Promise<void>;
  resetRedis(): Promise<void>;
}

export interface TestAppOverrides {
  greenApiAlwaysFail?: boolean;
}

let cachedSkipReason: string | null | undefined;

/**
 * Проверяет доступность Postgres+Redis. Если хотя бы один сервис недоступен —
 * возвращает причину skip; интеграционные тесты пометят suite как skipped.
 */
export async function shouldSkipIntegration(): Promise<string | null> {
  if (cachedSkipReason !== undefined) return cachedSkipReason;
  const reasons: string[] = [];

  // Redis — быстрая проверка через ioredis
  try {
    const r = new Redis(process.env.REDIS_URL!, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 2000,
    });
    r.on('error', () => undefined); // глушим unhandled error event при ECONNREFUSED
    await r.connect();
    await r.ping();
    await r.quit();
  } catch (err) {
    reasons.push(`redis: ${(err as Error).message}`);
  }

  // Postgres — через прямой TCP-коннект из ioredis нельзя; пробуем PrismaClient
  if (reasons.length === 0) {
    try {
      const { PrismaClient } = await import('@prisma/client');
      const pg = new PrismaClient();
      await pg.$connect();
      await pg.$queryRaw`SELECT 1`;
      await pg.$disconnect();
    } catch (err) {
      reasons.push(`postgres: ${(err as Error).message}`);
    }
  }

  cachedSkipReason = reasons.length > 0 ? reasons.join('; ') : null;
  return cachedSkipReason;
}

// Минимальный набор корневых таблиц: всё пользовательское каскадится через
// FK от User, всё биллинговое — через Tariff/Order, всё антифродовое не имеет
// FK на User и чистится отдельно. Каталог/гео (Brand/Model/.../Region/City) и
// ModerationConfig переживают reset — они сидятся один раз при migrate:reset.
const TABLES_TO_TRUNCATE = [
  'BlacklistEntry',
  'DeviceFingerprint',
  'FraudReport',
  'ListingScore',
  'Tariff',
  'User',
] as const;

export async function createTestApp(overrides: TestAppOverrides = {}): Promise<TestApp> {
  const mailbox = new TestMailbox();
  const greenApiSpy = {
    calls: [] as Array<{ phone: string; message: string }>,
    failNext: !!overrides.greenApiAlwaysFail,
  };

  const moduleBuilder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MAILER_ADAPTER)
    .useFactory({ factory: () => new TestMailerAdapter(mailbox) })
    .overrideProvider(GreenApiService)
    .useValue({
      send: async (phone: string, message: string) => {
        greenApiSpy.calls.push({ phone, message });
        if (greenApiSpy.failNext) {
          throw new Error('green-api mock: forced failure');
        }
      },
    });

  const moduleRef: TestingModule = await moduleBuilder.compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({ logger: false }),
    { bufferLogs: false, logger: false },
  );
  app.setGlobalPrefix('v1');

  const fastify = app.getHttpAdapter().getInstance() as unknown as FastifyInstance;
  await fastify.register(fastifyCookie, { secret: process.env.JWT_SECRET! });

  await app.init();

  // [track-J] Регистрируем после app.init() (Nest уже поставил свой
  // application/json парсер), но ДО fastify.ready() — после ready()
  // Fastify запрещает addContentTypeParser. Идемпотентно снимает
  // существующий парсер и ставит свой с захватом rawBody для
  // /v1/billing/webhook/*.
  registerWebhookRawBody(fastify);

  await fastify.ready();

  // Дожидаемся готовности всех BullMQ Worker'ов (inline mail/whatsapp/mx/avatar) —
  // иначе первый job после app.init() теряется в wait-state до reconnect.
  await app.get(QueueRegistry).waitForWorkersReady();

  const prisma = app.get(PrismaService);
  const env = app.get<AppEnv>(ENV);

  const ctx: TestApp = {
    app,
    fastify,
    prisma,
    mailbox,
    greenApiSpy,
    env,
    async close() {
      await app.close();
    },
    async resetDb() {
      const list = TABLES_TO_TRUNCATE.map((t) => `"${t}"`).join(', ');
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE;`);
    },
    async resetRedis() {
      const redis = app.get<Redis>(REDIS);
      // FLUSHDB только в test-окружении — защита от случайного запуска против dev redis
      if (process.env.NODE_ENV !== 'test') {
        throw new Error('resetRedis allowed only in NODE_ENV=test');
      }
      // BullMQ Worker'ы (mail, mxCheck, whatsappOtp, avatarCleanup) держат
      // подписки на ключи bull:*. После FLUSHDB они не получают новых job'ов
      // ~5s, пока не reconnect'нутся, — что ломает inline-доставку email'ов
      // в integration-тестах. Сохраняем bull:* ключи; тестовые artefact'ы
      // (rate-limiter, antifraud, otp) живут в отдельных ключах и убираются
      // через scan + del.
      const stream = redis.scanStream({ match: '*', count: 200 });
      const keysToDelete: string[] = [];
      for await (const batch of stream) {
        for (const key of batch as string[]) {
          if (!key.startsWith('bull:')) keysToDelete.push(key);
        }
      }
      if (keysToDelete.length > 0) {
        await redis.del(...keysToDelete);
      }
    },
  };

  return ctx;
}
