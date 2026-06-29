import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';

@Injectable()
export class CatalogCache {
  private readonly logger = new Logger(CatalogCache.name);

  constructor(@Inject(REDIS) private readonly client: Redis) {}

  private isReady(): boolean {
    return this.client.status === 'ready';
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.isReady()) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch (err) {
      this.logger.warn({ err: (err as Error).message, key }, 'cache GET failed');
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSec: number): Promise<void> {
    if (!this.isReady()) return;
    try {
      await this.client.setex(key, ttlSec, JSON.stringify(value));
    } catch (err) {
      this.logger.warn({ err: (err as Error).message, key }, 'cache SET failed');
    }
  }
}
