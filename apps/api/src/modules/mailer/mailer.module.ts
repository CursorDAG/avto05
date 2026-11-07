import { QUEUES } from '@avto05/types';
import { Inject, Injectable, Logger, Module, type OnModuleInit } from '@nestjs/common';

import { QueueModule, QueueRegistry } from '../../common/queue/queue.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

import { MailerService } from './mailer.service.js';
import type { MailerAdapter, MailMessage } from './mailer.types.js';
import { SmtpMailerAdapter } from './smtp.adapter.js';
import { UniSenderGoMailerAdapter } from './unisender-go.adapter.js';

export const MAILER_ADAPTER = Symbol.for('avto05.mailer.adapter');

@Injectable()
class MailerProcessorRunner implements OnModuleInit {
  private readonly logger = new Logger('MailerProcessor');

  constructor(
    @Inject(QueueRegistry) private readonly queues: QueueRegistry,
    @Inject(MAILER_ADAPTER) private readonly adapter: MailerAdapter,
  ) {}

  onModuleInit(): void {
    // Очередь mail обрабатывает только API: apps/worker её не подписан. В
    // production WORKER_INLINE=0, поэтому без force письма верификации и
    // сброса пароля копились в Redis и никогда не отправлялись.
    this.queues.registerInlineProcessor(
      QUEUES.mail,
      async (job) => {
        const message = job.data as MailMessage;
        try {
          await this.adapter.send(message);
        } catch (err) {
          this.logger.error(
            `mail send failed adapter=${this.adapter.id} job=${job.id ?? '?'} error=${(err as Error).message}`,
          );
          throw err;
        }
      },
      undefined,
      { force: true },
    );
    this.logger.log(`mail processor active adapter=${this.adapter.id}`);
  }
}

@Module({
  imports: [QueueModule],
  providers: [
    {
      provide: MAILER_ADAPTER,
      inject: [ENV],
      useFactory: (env: AppEnv): MailerAdapter =>
        env.UNISENDER_GO_API_KEY ? new UniSenderGoMailerAdapter(env) : new SmtpMailerAdapter(env),
    },
    MailerService,
    MailerProcessorRunner,
  ],
  exports: [MailerService],
})
export class MailerModule {}
