import { Controller, Get, HttpCode, HttpStatus, Inject, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import Redis from 'ioredis';

import { Public } from '../../common/auth/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface HealthResponse {
  status: 'ok';
  uptime: number;
  version: string;
}

interface ReadinessResponse {
  status: 'ready' | 'not_ready';
  checks: {
    database: 'ok' | 'fail';
    redis: 'ok' | 'fail' | 'skipped';
  };
}

@Controller()
export class HealthController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Public()
  @Get('health')
  @HttpCode(HttpStatus.OK)
  health(): HealthResponse {
    return {
      status: 'ok',
      uptime: Math.round(process.uptime()),
      version: process.env.APP_VERSION ?? '0.0.0',
    };
  }

  @Public()
  @Get('ready')
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<ReadinessResponse> {
    const dbOk = await this.prisma.ping();

    let redisStatus: 'ok' | 'fail' | 'skipped' = 'skipped';
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      redisStatus = await this.pingRedis(redisUrl);
    }

    const allOk = dbOk && redisStatus !== 'fail';
    void reply.status(allOk ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return {
      status: allOk ? 'ready' : 'not_ready',
      checks: {
        database: dbOk ? 'ok' : 'fail',
        redis: redisStatus,
      },
    };
  }

  private async pingRedis(url: string): Promise<'ok' | 'fail'> {
    const client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
    });
    try {
      await client.connect();
      const pong = await client.ping();
      return pong === 'PONG' ? 'ok' : 'fail';
    } catch {
      return 'fail';
    } finally {
      client.disconnect();
    }
  }
}
