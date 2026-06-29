import { Inject, Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Redis } from 'ioredis';

import { REDIS } from '../redis/redis.module.js';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

const INCR_SCRIPT = `
local total = redis.call('INCR', KEYS[1])
if total == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
return {total, ttl}
`;

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const fullKey = `throttle:${throttlerName}:${key}`;
    const blockedKey = `${fullKey}:blocked`;

    if (blockDuration > 0) {
      const blockedRemain = await this.redis.pttl(blockedKey);
      if (blockedRemain > 0) {
        return {
          totalHits: limit + 1,
          timeToExpire: 0,
          isBlocked: true,
          timeToBlockExpire: blockedRemain,
        };
      }
    }

    const result = (await this.redis.eval(INCR_SCRIPT, 1, fullKey, ttl)) as [number, number];
    const totalHits = Number(result[0]);
    const ttlRemain = Number(result[1]);

    let isBlocked = false;
    let timeToBlockExpire = 0;
    if (totalHits > limit) {
      if (blockDuration > 0) {
        await this.redis.set(blockedKey, '1', 'PX', blockDuration, 'NX');
        isBlocked = true;
        timeToBlockExpire = blockDuration;
      } else {
        isBlocked = true;
        timeToBlockExpire = ttlRemain > 0 ? ttlRemain : ttl;
      }
    }

    return {
      totalHits,
      timeToExpire: ttlRemain > 0 ? ttlRemain : ttl,
      isBlocked,
      timeToBlockExpire,
    };
  }
}
