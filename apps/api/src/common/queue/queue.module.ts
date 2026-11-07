import { QUEUES } from '@avto05/types';
import { Global, Inject, Injectable, Logger, Module, type OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type Processor, type WorkerOptions } from 'bullmq';
import { Redis } from 'ioredis';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { REDIS, RedisModule } from '../redis/redis.module.js';

export const QUEUE_REGISTRY = Symbol.for('avto05.queue.registry');

// Имена очередей — из общего реестра @avto05/types (источник правды).
// api публикует jobs, apps/worker (трек C) их потребляет; в dev/CI работает
// inline-режим под WORKER_INLINE=1, пока worker не имеет моих процессоров.
export type QueueName =
  | typeof QUEUES.mail
  | typeof QUEUES.mxCheck
  | typeof QUEUES.whatsappOtp
  | typeof QUEUES.avatarCleanup;

const ALL_QUEUES: readonly QueueName[] = [
  QUEUES.mail,
  QUEUES.mxCheck,
  QUEUES.whatsappOtp,
  QUEUES.avatarCleanup,
] as const;

interface QueueRegistryEntry {
  name: QueueName;
  queue: Queue;
}

@Injectable()
export class QueueRegistry implements OnModuleDestroy {
  private readonly logger = new Logger(QueueRegistry.name);
  private readonly queues = new Map<QueueName, Queue>();
  private readonly workers: Worker[] = [];
  private readonly extraConnections: Redis[] = [];

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: AppEnv,
  ) {
    for (const name of ALL_QUEUES) {
      this.queues.set(
        name,
        new Queue(name, {
          connection: this.redis,
          defaultJobOptions: {
            attempts: 5,
            backoff: { type: 'exponential', delay: 2000 },
            removeOnComplete: { count: 200 },
            removeOnFail: { age: 7 * 24 * 3600 },
          },
        }),
      );
    }
  }

  private createWorkerConnection(): Redis {
    // BullMQ Worker блокирующе ждёт jobs (BLPOP / XREADGROUP) — этому требуется
    // выделенный ioredis connection. Шарить с REDIS-singleton'ом нельзя:
    // после первого blocking call connection переходит в blocking mode и
    // другие модули (rate-limiter, antifraud, integration resetRedis) либо
    // встают в очередь, либо ломают Worker'у subscription на bull:*:events.
    // Также `redis.duplicate()` ведёт себя нестабильно с pub/sub под bullmq 5.x
    // (теряются уведомления о новых job'ах после первого drained); создаём
    // полностью независимый ioredis из REDIS_URL.
    const conn = new Redis(this.env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false,
    });
    // Глушим 'Connection is closed' на graceful-shutdown — ioredis эмитит
    // error event при закрытии socket'а с pending commands.
    conn.on('error', () => undefined);
    this.extraConnections.push(conn);
    return conn;
  }

  get(name: QueueName): Queue {
    const q = this.queues.get(name);
    if (!q) throw new Error(`Queue not registered: ${String(name)}`);
    return q;
  }

  /**
   * Регистрирует inline-processor под флагом WORKER_INLINE=1.
   * force=true нужен для очередей, у которых нет потребителя в apps/worker:
   * без него в production (WORKER_INLINE=0) jobs навсегда остаются в Redis.
   */
  registerInlineProcessor(
    name: QueueName,
    processor: Processor,
    options?: Partial<WorkerOptions>,
    flags?: { force?: boolean },
  ): void {
    if (!this.env.WORKER_INLINE && !flags?.force) {
      this.logger.log(`skip inline worker for "${name}" (WORKER_INLINE=0)`);
      return;
    }
    const worker = new Worker(name, processor, {
      connection: this.createWorkerConnection(),
      concurrency: 4,
      ...options,
    });
    worker.on('failed', (job, err) => {
      this.logger.error(
        `queue=${name} job=${job?.id ?? '?'} attempt=${job?.attemptsMade ?? 0} error=${err.message}`,
      );
    });
    this.workers.push(worker);
    this.logger.log(`inline worker started: queue="${name}"`);
  }

  list(): QueueRegistryEntry[] {
    return Array.from(this.queues.entries()).map(([name, queue]) => ({ name, queue }));
  }

  // BullMQ Worker'ы подключаются к Redis lazily; до момента ready они не
  // подхватывают существующие job'ы из wait-list, что в integration-тестах
  // ловит race "первый job после app.init() не доставлен". Ожидаем пока все
  // активные inline-worker'ы установят соединение.
  async waitForWorkersReady(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.waitUntilReady()));
  }

  async onModuleDestroy(): Promise<void> {
    // Worker.close() закрывает свой commands connection; subscriber-connection
    // нужно закрыть отдельно. Bullmq делает это под капотом, но extra
    // connections (создаются в createWorkerConnection) могут оставаться
    // в pending state — тушим их quietly, чтобы не было unhandled rejections.
    await Promise.all(this.workers.map((w) => w.close().catch(() => undefined)));
    await Promise.all(
      Array.from(this.queues.values()).map((q) => q.close().catch(() => undefined)),
    );
    await Promise.all(
      this.extraConnections.map((c) => {
        c.removeAllListeners('error');
        return c.status === 'end' ? Promise.resolve() : c.quit().catch(() => undefined);
      }),
    );
  }
}

@Global()
@Module({
  imports: [RedisModule],
  providers: [QueueRegistry],
  exports: [QueueRegistry],
})
export class QueueModule {}
