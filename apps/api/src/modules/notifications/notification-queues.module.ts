import { createHash } from 'node:crypto';

import {
  NOTIFICATION_QUEUES,
  type NotificationEvent,
  type NotificationEventType,
} from '@avto05/validators';
import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import { REDIS, RedisModule } from '../../common/redis/redis.module.js';

export const NOTIFICATION_QUEUE_REGISTRY = Symbol.for('avto05.notifications.queues');

export type NotificationQueueRegistryShape = Readonly<{
  events: Queue<NotificationEvent>;
  email: Queue;
  whatsapp: Queue;
  push: Queue;
  telegram: Queue;
  /** Стабильный jobId по payload — идемпотентность publish'а событий. */
  buildEventJobId(event: NotificationEvent): string;
}>;

@Injectable()
export class NotificationQueueRegistry implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationQueueRegistry.name);
  readonly shape: NotificationQueueRegistryShape;
  private readonly all: Queue[];

  constructor(@Inject(REDIS) private readonly redis: Redis) {
    const defaults = {
      attempts: 5,
      backoff: { type: 'exponential' as const, delay: 2000 },
      removeOnComplete: { count: 500 },
      removeOnFail: { age: 7 * 24 * 3600 },
    };
    const make = <T = unknown>(name: string): Queue<T> =>
      new Queue<T>(name, { connection: this.redis, defaultJobOptions: defaults });

    this.shape = {
      events: make<NotificationEvent>(NOTIFICATION_QUEUES.events),
      email: make(NOTIFICATION_QUEUES.email),
      whatsapp: make(NOTIFICATION_QUEUES.whatsapp),
      push: make(NOTIFICATION_QUEUES.push),
      telegram: make(NOTIFICATION_QUEUES.telegram),
      buildEventJobId,
    };
    this.all = [
      this.shape.events,
      this.shape.email,
      this.shape.whatsapp,
      this.shape.push,
      this.shape.telegram,
    ];
    this.logger.log(`notification queues ready: ${this.all.map((q) => q.name).join(', ')}`);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.all.map((q) => q.close()));
  }
}

function buildEventJobId(event: NotificationEvent): string {
  if (event.dedupeKey) {
    return `notif-${event.type}-${event.userId}-${event.dedupeKey}`;
  }
  const fingerprint = JSON.stringify({
    t: event.type,
    u: event.userId,
    title: event.title,
    body: event.body,
    meta: event.meta,
  });
  const h = createHash('sha256').update(fingerprint).digest('hex').slice(0, 16);
  return `notif-${event.type}-${event.userId}-${h}`;
}

// Хелперы продьюсеров (других треков): тонкий типизированный фасад поверх Queue.
@Injectable()
export class NotificationProducer {
  private readonly logger = new Logger(NotificationProducer.name);

  constructor(private readonly registry: NotificationQueueRegistry) {}

  async publish(event: NotificationEvent): Promise<void> {
    const jobId = this.registry.shape.buildEventJobId(event);
    await this.registry.shape.events.add(event.type, event, { jobId });
    this.logger.debug(
      `publish event=${event.type} userId=${maskId(event.userId)} job=${jobId}`,
    );
  }

  async publishMany(events: NotificationEvent[]): Promise<void> {
    await Promise.all(events.map((e) => this.publish(e)));
  }

  /** Удобный шорткат с ручным dedupeKey. */
  async publishTyped(input: {
    type: NotificationEventType;
    userId: string;
    title: string;
    body: string;
    meta?: Record<string, unknown>;
    dedupeKey?: string;
  }): Promise<void> {
    await this.publish({
      type: input.type,
      userId: input.userId,
      title: input.title,
      body: input.body,
      meta: input.meta ?? {},
      ...(input.dedupeKey !== undefined ? { dedupeKey: input.dedupeKey } : {}),
    });
  }
}

function maskId(id: string): string {
  if (id.length <= 6) return '***';
  return `${id.slice(0, 4)}***${id.slice(-2)}`;
}

@Global()
@Module({
  imports: [RedisModule],
  providers: [NotificationQueueRegistry, NotificationProducer],
  exports: [NotificationQueueRegistry, NotificationProducer],
})
export class NotificationQueuesModule {}
