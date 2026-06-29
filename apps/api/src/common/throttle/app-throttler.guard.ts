import { Inject, Injectable } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { TooManyRequests } from '../exceptions/http-problem.js';

interface AuthedRequest extends FastifyRequest {
  user?: { id?: string };
}

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  // Reflector + ThrottlerStorage инжектируются базовым классом через токены —
  // мы не должны их перекрывать; внедряем только наш ENV.
  @Inject(ENV)
  private readonly env!: AppEnv;

  override async getTracker(req: AuthedRequest): Promise<string> {
    if (req.user?.id) return `u:${req.user.id}`;
    return `ip:${this.extractIp(req)}`;
  }

  override async throwThrottlingException(
    _context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    throw TooManyRequests('Слишком много запросов, попробуйте позже.', {
      code: 'rate_limited',
      detail: `tracker=${detail.tracker}, limit=${detail.limit}, ttl=${detail.ttl}, retry-after=${Math.max(1, Math.ceil(detail.timeToExpire / 1000))}s`,
    });
  }

  private extractIp(req: FastifyRequest): string {
    if (this.env.THROTTLE_TRUST_PROXY) {
      const fwd = req.headers['x-forwarded-for'];
      if (typeof fwd === 'string' && fwd.length > 0) {
        return fwd.split(',')[0]!.trim();
      }
    }
    return req.ip || '0.0.0.0';
  }
}
