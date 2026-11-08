// [track-H] Push-канал: моки BullMQ Worker (без Redis) и web-push (без сети).
// Проверяем контракт job'а, payload в SW и обработку протухших подписок.

import { createECDH } from 'node:crypto';

import { NOTIFICATION_QUEUES } from '@avto05/validators';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  workers: [] as Array<{
    name: string;
    processor: (job: { id?: string; data: unknown }) => Promise<unknown>;
  }>,
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

vi.mock('bullmq', () => {
  class Worker {
    name: string;
    processor: (job: { id?: string; data: unknown }) => Promise<unknown>;
    on = vi.fn();
    close = vi.fn().mockResolvedValue(undefined);

    constructor(
      name: string,
      processor: (job: { id?: string; data: unknown }) => Promise<unknown>,
    ) {
      this.name = name;
      this.processor = processor;
      mocks.workers.push(this as never);
    }
  }
  return { Worker };
});

vi.mock('web-push', () => ({
  default: {
    setVapidDetails: mocks.setVapidDetails,
    sendNotification: mocks.sendNotification,
  },
}));

import { createNotificationsPushWorker, type NotificationsPushDeps } from '../push.processor.js';

interface LoggerMock {
  info: ReturnType<typeof vi.fn>;
  warn: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
  debug: ReturnType<typeof vi.fn>;
  child: ReturnType<typeof vi.fn>;
}

function makeLogger(): LoggerMock {
  const logger: LoggerMock = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    child: vi.fn(() => logger),
  };
  return logger;
}

function makeVapidConfig(): NonNullable<NotificationsPushDeps['vapid']> {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const publicKey = ecdh.getPublicKey().toString('base64url');
  const privateKey = ecdh.getPrivateKey().toString('base64url');
  return { publicKey, privateKey, subject: 'mailto:avto05@3k.su' };
}

interface DeviceRow {
  id: string;
  token: string;
}

function makeSubscriptionToken(deviceId: string): string {
  return JSON.stringify({
    endpoint: `https://fcm.googleapis.com/fcm/send/${deviceId}`,
    keys: {
      p256dh:
        'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
  });
}

function makeRuntime(options: { devices?: DeviceRow[]; vapid?: NotificationsPushDeps['vapid'] }): {
  prisma: {
    deviceToken: {
      findMany: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
  };
  logger: LoggerMock;
  runJob: (data: unknown) => Promise<unknown>;
} {
  const prisma = {
    deviceToken: {
      findMany: vi.fn().mockResolvedValue(options.devices ?? []),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const logger = makeLogger();
  const redis = {} as never;
  createNotificationsPushWorker({
    redis,
    prisma: prisma as never,
    logger: logger as never,
    vapid: options.vapid === undefined ? makeVapidConfig() : options.vapid,
    createWorkerConnection: () => redis,
  });
  const worker = mocks.workers[mocks.workers.length - 1]!;
  return {
    prisma,
    logger,
    runJob: (data: unknown) => worker.processor({ id: 'push-1', data }),
  };
}

const jobPayload = {
  userId: 'u1',
  title: 'Новое сообщение',
  body: 'Привет! Есть ещё?',
  url: '/messages/c1',
};

describe('notifications push processor', () => {
  beforeEach(() => {
    mocks.workers.length = 0;
    mocks.setVapidDetails.mockReset();
    mocks.sendNotification.mockReset();
    mocks.sendNotification.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('создаёт Worker на очереди notifications.push', () => {
    makeRuntime({});

    expect(mocks.workers[0]!.name).toBe(NOTIFICATION_QUEUES.push);
  });

  it('шлёт push с payload {title, body, url} на каждый WEB device юзера', async () => {
    const { prisma, runJob } = makeRuntime({
      devices: [
        { id: 'd1', token: makeSubscriptionToken('d1') },
        { id: 'd2', token: makeSubscriptionToken('d2') },
      ],
    });

    await runJob(jobPayload);

    expect(prisma.deviceToken.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1', platform: 'WEB' },
    });
    expect(mocks.sendNotification).toHaveBeenCalledTimes(2);
    const sentBody = mocks.sendNotification.mock.calls[0]![1] as string;
    expect(JSON.parse(sentBody)).toEqual({
      title: 'Новое сообщение',
      body: 'Привет! Есть ещё?',
      url: '/messages/c1',
    });
  });

  it('без url в job payload — в push уходит payload без url', async () => {
    const { runJob } = makeRuntime({ devices: [{ id: 'd1', token: makeSubscriptionToken('d1') }] });

    await runJob({ userId: 'u1', title: 'Платёж прошёл', body: 'Оплачено 500 ₽.' });

    const sentBody = mocks.sendNotification.mock.calls[0]![1] as string;
    expect(JSON.parse(sentBody)).toEqual({ title: 'Платёж прошёл', body: 'Оплачено 500 ₽.' });
  });

  it('битый JSON в device.token пропускается, device не удаляется', async () => {
    const { prisma, runJob } = makeRuntime({
      devices: [
        { id: 'broken', token: 'not-json' },
        { id: 'd1', token: makeSubscriptionToken('d1') },
      ],
    });

    await runJob(jobPayload);

    expect(prisma.deviceToken.deleteMany).not.toHaveBeenCalled();
    expect(mocks.sendNotification).toHaveBeenCalledOnce();
  });

  it.each([404, 410])(
    'статус %i от push-сервиса → device удаляется, job не падает',
    async (statusCode) => {
      const { prisma, runJob } = makeRuntime({
        devices: [{ id: 'd1', token: makeSubscriptionToken('d1') }],
      });
      mocks.sendNotification.mockRejectedValueOnce(
        Object.assign(new Error('Received unexpected response code'), { statusCode }),
      );

      await expect(runJob(jobPayload)).resolves.toBeUndefined();

      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({ where: { id: 'd1' } });
    },
  );

  it('404/410 по одному device не мешает отправке на остальные', async () => {
    const { prisma, runJob } = makeRuntime({
      devices: [
        { id: 'd1', token: makeSubscriptionToken('d1') },
        { id: 'd2', token: makeSubscriptionToken('d2') },
      ],
    });
    mocks.sendNotification
      .mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
      .mockResolvedValueOnce({ statusCode: 201, body: '', headers: {} });

    await runJob(jobPayload);

    expect(mocks.sendNotification).toHaveBeenCalledTimes(2);
    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledOnce();
    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({ where: { id: 'd1' } });
  });

  it('прочие ошибки push-сервиса пробрасываются в BullMQ (job failed)', async () => {
    const { prisma, runJob } = makeRuntime({
      devices: [{ id: 'd1', token: makeSubscriptionToken('d1') }],
    });
    const error = Object.assign(new Error('Received unexpected response code'), {
      statusCode: 500,
    });
    mocks.sendNotification.mockRejectedValueOnce(error);

    await expect(runJob(jobPayload)).rejects.toBe(error);
    expect(prisma.deviceToken.deleteMany).not.toHaveBeenCalled();
  });

  it('невалидный job payload логируется и не приводит к запросу в БД', async () => {
    const { prisma, logger, runJob } = makeRuntime({});

    await runJob({ userId: 'u1' });

    expect(prisma.deviceToken.findMany).not.toHaveBeenCalled();
    expect(mocks.sendNotification).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it('без VAPID-ключей канал disabled: job не падает, push не шлётся', async () => {
    const { prisma, logger, runJob } = makeRuntime({ devices: [], vapid: null });

    await runJob(jobPayload);

    expect(prisma.deviceToken.findMany).toHaveBeenCalledOnce();
    expect(mocks.sendNotification).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalled();
  });
});
