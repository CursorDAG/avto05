import { createECDH } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

vi.mock('web-push', () => ({
  default: {
    setVapidDetails: mocks.setVapidDetails,
    sendNotification: mocks.sendNotification,
  },
}));

import {
  SubscriptionGoneError,
  WebPushProvider,
  type PushPayload,
  type VapidConfig,
  type WebPushSubscription,
} from '../webpush.js';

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

// Ключи генерируем в памяти на каждый прогон: реальные VAPID в репозиторий
// не попадают. Формат тот же, что у web-push generate-vapid-keys (65/32 байта).
function makeVapidConfig(): VapidConfig {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    publicKey: fixedBase64Url(ecdh.getPublicKey(), 65),
    privateKey: fixedBase64Url(ecdh.getPrivateKey(), 32),
    subject: 'mailto:avto05@3k.su',
  };
}

function fixedBase64Url(buf: Buffer, length: number): string {
  const padded =
    buf.length >= length
      ? buf.subarray(buf.length - length)
      : Buffer.concat([Buffer.alloc(length - buf.length), buf]);
  return padded.toString('base64url');
}

function makeSubscription(): WebPushSubscription {
  return {
    endpoint: 'https://fcm.googleapis.com/fcm/send/device-token',
    keys: {
      p256dh:
        'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
  };
}

const payload: PushPayload = {
  title: 'Новое сообщение',
  body: 'Привет! Есть ещё?',
  url: '/messages/c1',
};

function makeProvider(cfg: VapidConfig | null = makeVapidConfig()): {
  provider: WebPushProvider;
  logger: LoggerMock;
} {
  const logger = makeLogger();
  // Тестовый logger повторяет только то подмножество pino, которое использует провайдер.
  const provider = new WebPushProvider(cfg, logger as never);
  return { provider, logger };
}

describe('WebPushProvider', () => {
  beforeEach(() => {
    mocks.setVapidDetails.mockReset();
    mocks.sendNotification.mockReset();
    mocks.sendNotification.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('setVapidDetails получает subject и ключи из конфига', () => {
    const cfg = makeVapidConfig();
    const { provider } = makeProvider(cfg);

    expect(mocks.setVapidDetails).toHaveBeenCalledWith(cfg.subject, cfg.publicKey, cfg.privateKey);
    expect(provider.isAvailable()).toBe(true);
  });

  it('без VAPID-ключей канал — no-op без сетевого вызова', async () => {
    const { provider, logger } = makeProvider(null);

    expect(provider.isAvailable()).toBe(false);
    await provider.send(makeSubscription(), payload);

    expect(mocks.sendNotification).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('битые ключи не роняют конструктор: канал выключается, ошибка в логе', async () => {
    mocks.setVapidDetails.mockImplementationOnce(() => {
      throw new Error('Vapid public key should be 65 bytes long when decoded.');
    });
    const { provider, logger } = makeProvider();

    expect(provider.isAvailable()).toBe(false);
    expect(logger.error).toHaveBeenCalledOnce();

    await provider.send(makeSubscription(), payload);
    expect(mocks.sendNotification).not.toHaveBeenCalled();
  });

  it('шлёт зашифрованный JSON-payload через sendNotification с TTL', async () => {
    const { provider, logger } = makeProvider();
    const subscription = makeSubscription();

    await provider.send(subscription, payload);

    expect(mocks.sendNotification).toHaveBeenCalledOnce();
    const [calledSubscription, calledBody, options] = mocks.sendNotification.mock.calls[0]!;
    expect(calledSubscription).toEqual(subscription);
    expect(options).toEqual({ TTL: 86_400 });
    expect(JSON.parse(calledBody as string)).toEqual({
      title: 'Новое сообщение',
      body: 'Привет! Есть ещё?',
      url: '/messages/c1',
    });
    expect(logger.info).toHaveBeenCalledOnce();
  });

  it.each([404, 410])(
    'статус %i → SubscriptionGoneError (device надо удалить)',
    async (statusCode) => {
      const { provider } = makeProvider();
      mocks.sendNotification.mockRejectedValueOnce(
        Object.assign(new Error('Received unexpected response code'), { statusCode }),
      );

      const promise = provider.send(makeSubscription(), payload);

      await expect(promise).rejects.toBeInstanceOf(SubscriptionGoneError);
      await expect(promise).rejects.toMatchObject({ gone: true });
    },
  );

  it('прочие ошибки push-сервиса пробрасываются и логируются', async () => {
    const { provider, logger } = makeProvider();
    const error = Object.assign(new Error('Received unexpected response code'), {
      statusCode: 500,
    });
    mocks.sendNotification.mockRejectedValueOnce(error);

    await expect(provider.send(makeSubscription(), payload)).rejects.toBe(error);
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it('слишком длинный body обрезается до лимита payload push-сервиса', async () => {
    const { provider } = makeProvider();
    const longBody = 'я'.repeat(2000); // 4000 байт UTF-8 — больше 4096 с обвязкой RFC 8291

    await provider.send(makeSubscription(), { title: 'Заголовок', body: longBody, url: '/x' });

    const sentBody = mocks.sendNotification.mock.calls[0]![1] as string;
    const parsed = JSON.parse(sentBody) as { title: string; body: string; url: string };
    expect(Buffer.byteLength(sentBody, 'utf8')).toBeLessThanOrEqual(3800);
    expect(parsed.title).toBe('Заголовок');
    expect(parsed.url).toBe('/x');
    expect(parsed.body.length).toBeGreaterThan(0);
    expect(parsed.body.length).toBeLessThan(longBody.length);
  });
});
