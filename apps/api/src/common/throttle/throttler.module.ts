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
        // Глобальный default: 600/мин (prod) на (userId|IP); в development
        // дефолт мягче, чтобы e2e не упирался. Маршруты перекрывают его через
        // RateLimit(...) — см. common/throttle/rate-limit.ts.
        throttlers: [{ name: 'default', ttl: 60_000, limit: env.THROTTLE_DEFAULT_LIMIT }],
        storage,
        skipIf: () => env.NODE_ENV === 'test',
      }),
    }),
  ],
  providers: [RedisThrottlerStorage, AppThrottlerGuard],
  exports: [ThrottlerModule, RedisThrottlerStorage, AppThrottlerGuard],
})
export class AppThrottlerModule {}
