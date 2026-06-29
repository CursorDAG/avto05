import { Global, Module } from '@nestjs/common';

import { ConfigModule } from '../../config/config.module.js';

import { PostHogService } from './posthog.service.js';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [PostHogService],
  exports: [PostHogService],
})
export class AnalyticsModule {}
