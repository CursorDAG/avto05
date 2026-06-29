import { Global, Module } from '@nestjs/common';
import { ThrottlerModule, type ThrottlerModuleOptions } from '@nestjs/throttler';

import { ConfigModule, ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { RedisModule } from '../redis/redis.module.js';

import { AppThrottlerGuard } from './app-throttler.guard.js';
import { RedisThrottlerStorage } from './redis-throttler-storage.service.js';

@Global()
@Module({
  imports: [
    ConfigModule,
    RedisModule,
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule, RedisModule],
      inject: [ENV, RedisThrottlerStorage],
      useFactory: (env: AppEnv, storage: RedisThrottlerStorage): ThrottlerModuleOptions => ({
        // Глобальный default: 600 запросов в минуту на (userId|IP).
        // C/B/E навешивают свои @Throttle({ name: ..., limit, ttl }) поверх.
        throttlers: [{ name: 'default', ttl: 60_000, limit: 600 }],
        storage,
        skipIf: () => env.NODE_ENV === 'test',
      }),
    }),
  ],
  providers: [RedisThrottlerStorage, AppThrottlerGuard],
  exports: [ThrottlerModule, RedisThrottlerStorage, AppThrottlerGuard],
})
export class AppThrottlerModule {}
