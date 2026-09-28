import 'reflect-metadata';
import { randomUUID } from 'node:crypto';

import { openApiDocument } from '@avto05/validators';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyMultipart from '@fastify/multipart';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import type { FastifyInstance } from 'fastify';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { loadEnv } from './config/env.js';

function parseCorsOrigin(value: string | undefined): boolean | string | string[] {
  if (!value || value === 'true') {
    return process.env.NODE_ENV === 'production' ? false : true;
  }
  if (value === 'false') return false;
  if (value === '*') return true;
  if (value.includes(',')) return value.split(',').map((s) => s.trim()).filter(Boolean);
  return value;
}

async function bootstrap(): Promise<void> {
  const env = loadEnv();

  const adapter = new FastifyAdapter({
    logger: false,
    // За nginx без этого req.ip = адрес прокси, и все пользователи делят один
    // rate-limit бакет. Доверяем ровно одному hop'у: берём адрес, который дописал
    // наш nginx, а не левый край X-Forwarded-For, который клиент подделывает.
    trustProxy: env.THROTTLE_TRUST_PROXY ? 1 : false,
    genReqId: (req: { headers: Record<string, string | string[] | undefined> }) =>
      (req.headers['x-request-id'] as string | undefined) ?? randomUUID(),
    requestIdHeader: 'x-request-id',
    disableRequestLogging: true,
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    bufferLogs: true,
  });

  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('v1', { exclude: ['docs', 'docs/*', 'openapi.json'] });
  app.enableShutdownHooks();

  const fastifyInstance = app
    .getHttpAdapter()
    .getInstance() as unknown as FastifyInstance;

  await fastifyInstance.register(fastifyCookie, {
    secret: env.JWT_SECRET,
  });

  // [phase-2.5 drive-by] Регистрируем парсер ПОСЛЕ app.init() (как в
  // test-app.ts), иначе Nest при listen() попробует поставить свой
  // application/json парсер поверх — Fastify бросит FST_ERR_CTP_ALREADY_PRESENT.
  // [track-J] Капчер raw-body для HMAC-валидации webhook'ов ЮKassa.
  // См. apps/api/src/modules/billing/webhook-raw-body.ts.
  await app.init();
  const { registerWebhookRawBody } = await import('./modules/billing/webhook-raw-body.js');
  registerWebhookRawBody(fastifyInstance);

  await fastifyInstance.register(fastifyCors, {
    origin: parseCorsOrigin(env.CORS_ORIGIN),
    credentials: true,
  });

  // [track-O5] multipart нужен для POST /v1/vin/recognize. Лимит fileSize
  // дублируется в контроллере (см. VIN_OCR_MAX_BYTES) — здесь стоит верхняя
  // граница на уровне парсера, чтобы не буферизовать гигабайты.
  await fastifyInstance.register(fastifyMultipart, {
    limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5 },
  });

  const document = openApiDocument();
  fastifyInstance.get('/openapi.json', async () => document);

  await fastifyInstance.register(fastifySwagger, {
    mode: 'static',
    specification: { document },
  } as never);

  await fastifyInstance.register(fastifySwaggerUi, {
    routePrefix: '/docs',
    uiConfig: { docExpansion: 'list', deepLinking: true },
    staticCSP: true,
  });

  const port = env.PORT;
  const host = env.HOST;

  await app.listen(port, host);

  const baseLogger = app.get(Logger);
  baseLogger.log(
    `api ready: http://${host}:${port}/v1   docs: http://${host}:${port}/docs`,
    'Bootstrap',
  );

  const shutdown = async (signal: string): Promise<void> => {
    baseLogger.log(`received ${signal}, shutting down...`, 'Bootstrap');
    await app.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
   
  console.error('Failed to bootstrap NestJS app:', err);
  process.exit(1);
});
