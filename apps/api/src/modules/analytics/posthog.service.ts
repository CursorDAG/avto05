import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PostHog } from 'posthog-node';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

export type AnalyticsProps = Record<string, unknown>;

export interface CaptureInput {
  distinctId: string;
  event: string;
  properties?: AnalyticsProps;
}

@Injectable()
export class PostHogService implements OnModuleDestroy {
  private readonly logger = new Logger(PostHogService.name);
  private readonly client: PostHog | null;

  constructor(@Inject(ENV) env: AppEnv) {
    const key = env.POSTHOG_SERVER_KEY;
    if (!key) {
      this.client = null;
      this.logger.warn(
        'PostHog server-side отключён: POSTHOG_SERVER_KEY пуст. События не отправляются.',
      );
      return;
    }
    this.client = new PostHog(key, {
      host: env.POSTHOG_HOST,
      flushAt: 20,
      flushInterval: 10_000,
    });
  }

  capture(input: CaptureInput): void {
    if (!this.client) return;
    this.client.capture({
      distinctId: input.distinctId,
      event: input.event,
      properties: input.properties,
    });
  }

  identify(distinctId: string, traits?: AnalyticsProps): void {
    if (!this.client) return;
    this.client.identify({ distinctId, properties: traits });
  }

  get isEnabled(): boolean {
    return this.client !== null;
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.shutdown();
    } catch (err) {
      this.logger.warn(`PostHog shutdown failed: ${(err as Error).message}`);
    }
  }
}
