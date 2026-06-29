// [worker-audit] Dedicated ioredis connection per BullMQ Worker.
//
// BullMQ Worker блокирующе ждёт jobs (BLPOP / XREADGROUP / BRPOPLPUSH); этому
// нужен выделенный ioredis-клиент. Шарить с обычным sync-commands connection
// нельзя: после первого blocking call subscriber на `bull:*:events` теряет
// уведомления о новых job'ах, и Worker подбирает ровно один job, потом виснет
// (root cause Phase 3 #4b в apps/api, см. queue.module.ts там же).
//
// `redis.duplicate()` под bullmq 5.x ведёт себя нестабильно с pub/sub
// (теряются уведомления о новых job'ах после первого drained), поэтому
// создаём полностью независимый ioredis-клиент из REDIS_URL.
//
// `maxRetriesPerRequest: null` обязателен — без него ioredis ретраит pending
// command после disconnect и прерывает blocking BRPOPLPUSH.

import { Redis, type RedisOptions } from 'ioredis';

export interface WorkerConnectionRegistry {
  create(): Redis;
  closeAll(): Promise<void>;
}

export function createWorkerConnectionRegistry(
  redisUrl: string,
  optionsOverride: Partial<RedisOptions> = {},
): WorkerConnectionRegistry {
  const conns: Redis[] = [];
  return {
    create(): Redis {
      const conn = new Redis(redisUrl, {
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
        lazyConnect: false,
        ...optionsOverride,
      });
      // Глушим 'Connection is closed' на graceful-shutdown — ioredis эмитит
      // error event при закрытии socket'а с pending commands.
      conn.on('error', () => undefined);
      conns.push(conn);
      return conn;
    },
    async closeAll(): Promise<void> {
      await Promise.all(
        conns.map((c) => {
          c.removeAllListeners('error');
          return c.status === 'end' ? Promise.resolve() : c.quit().catch(() => undefined);
        }),
      );
      conns.length = 0;
    },
  };
}
