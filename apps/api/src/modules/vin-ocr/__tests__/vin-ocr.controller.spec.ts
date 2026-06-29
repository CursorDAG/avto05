import fastifyMultipart from '@fastify/multipart';
import { Module } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { VinOcrController } from '../vin-ocr.controller.js';
import { VinOcrService } from '../vin-ocr.service.js';

function multipartBody(filename: string, mime: string, payload: Buffer): {
  payload: Buffer;
  headers: Record<string, string>;
} {
  const boundary = '----vinocrtest' + Math.random().toString(36).slice(2);
  const head =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="image"; filename="${filename}"\r\n` +
    `Content-Type: ${mime}\r\n\r\n`;
  const tail = `\r\n--${boundary}--\r\n`;
  const body = Buffer.concat([Buffer.from(head, 'utf8'), payload, Buffer.from(tail, 'utf8')]);
  return {
    payload: body,
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`,
      'content-length': String(body.length),
    },
  };
}

const mockService = {
  recognize: vi.fn(async () => ({
    candidates: [{ vin: '1HGCM82633A004352', confidence: 0.92, valid: true }],
    cached: false,
  })),
};

@Module({
  controllers: [VinOcrController],
  providers: [{ provide: VinOcrService, useValue: mockService }],
})
class VinOcrTestModule {}

let app: NestFastifyApplication;
let fastify: FastifyInstance;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [VinOcrTestModule],
  }).compile();

  app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({ logger: false }),
    { logger: false },
  );
  app.setGlobalPrefix('v1');

  fastify = app.getHttpAdapter().getInstance() as unknown as FastifyInstance;
  await fastify.register(fastifyMultipart, {
    limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5 },
  });
  await app.init();
  await fastify.ready();
});

afterAll(async () => {
  if (app) await app.close();
});

describe('POST /v1/vin/recognize', () => {
  it('успех: распознаёт VIN из jpeg и возвращает кандидата с valid=true', async () => {
    const jpeg = await sharp({
      create: { width: 80, height: 30, channels: 3, background: '#ffffff' },
    })
      .jpeg()
      .toBuffer();
    const { payload, headers } = multipartBody('vin.jpg', 'image/jpeg', jpeg);

    const res = await fastify.inject({
      method: 'POST',
      url: '/v1/vin/recognize',
      payload,
      headers,
    });

    expect(res.statusCode).toBe(201);
    const body = res.json() as {
      candidates: Array<{ vin: string; valid: boolean; confidence: number }>;
      cached: boolean;
    };
    expect(body.candidates[0]?.vin).toBe('1HGCM82633A004352');
    expect(body.candidates[0]?.valid).toBe(true);
    expect(body.cached).toBe(false);
    expect(mockService.recognize).toHaveBeenCalled();
  });

  it('415: отказ на не-image content-type', async () => {
    const { payload, headers } = multipartBody(
      'doc.txt',
      'text/plain',
      Buffer.from('not an image', 'utf8'),
    );
    const res = await fastify.inject({
      method: 'POST',
      url: '/v1/vin/recognize',
      payload,
      headers,
    });
    expect(res.statusCode).toBe(415);
  });

  it('400: отказ если не multipart', async () => {
    const res = await fastify.inject({
      method: 'POST',
      url: '/v1/vin/recognize',
      payload: { foo: 'bar' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('413: отказ при превышении лимита размера', async () => {
    const huge = Buffer.alloc(11 * 1024 * 1024, 0xff);
    const { payload, headers } = multipartBody('big.jpg', 'image/jpeg', huge);
    const res = await fastify.inject({
      method: 'POST',
      url: '/v1/vin/recognize',
      payload,
      headers,
    });
    expect(res.statusCode).toBe(413);
  });
});
