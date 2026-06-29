import { BadRequestException } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FnpClient, type FnpFetchResult, type FnpHttpClient } from '../clients/fnp.client.js';
import { FsspClient } from '../clients/fssp.client.js';
import { ReportController } from '../report.controller.js';
import { ReportService } from '../report.service.js';

function makeRedisStub(initial: Record<string, string> = {}): Redis {
  const store = new Map<string, string>(Object.entries(initial));
  const stub = {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
      return 'OK';
    }),
  };
  return stub as unknown as Redis;
}

function makeFnpClient(result: FnpFetchResult): FnpClient {
  const client = new FnpClient();
  const spy = vi.fn(async () => result);
  (client as unknown as { searchByVin: typeof spy }).searchByVin = spy;
  (client as unknown as { searchByPlate: typeof spy }).searchByPlate = spy;
  return client;
}

function makeService(
  redis: Redis,
  fnp: FnpClient,
  fssp: FsspClient = new FsspClient(),
): ReportService {
  return new ReportService(redis, fnp, fssp);
}

const VALID_VIN = 'WBADT43452G296403';

describe('ReportController.byVin — валидация', () => {
  it('400 при невалидном VIN', async () => {
    const svc = makeService(makeRedisStub(), makeFnpClient({ status: 'ok', pledges: [] }));
    const ctrl = new ReportController(svc);
    await expect(ctrl.byVin('ABC')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ReportController.byPlate — валидация и нормализация', () => {
  it('нормализует кириллический госномер в латинский', async () => {
    const redis = makeRedisStub();
    const fnp = makeFnpClient({ status: 'ok', pledges: [] });
    const svc = makeService(redis, fnp);
    const ctrl = new ReportController(svc);
    const res = await ctrl.byPlate('а123вс77');
    expect(res.query.plate).toBe('A123BC77');
  });

  it('допускает латинский ввод с пробелами', async () => {
    const redis = makeRedisStub();
    const fnp = makeFnpClient({ status: 'ok', pledges: [] });
    const svc = makeService(redis, fnp);
    const ctrl = new ReportController(svc);
    const res = await ctrl.byPlate(' A 123 BC 777 ');
    expect(res.query.plate).toBe('A123BC777');
  });

  it('400 при номере с недопустимой буквой', async () => {
    const redis = makeRedisStub();
    const fnp = makeFnpClient({ status: 'ok', pledges: [] });
    const svc = makeService(redis, fnp);
    const ctrl = new ReportController(svc);
    await expect(ctrl.byPlate('Z123BC77')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ReportService — кэш Redis', () => {
  it('cache miss → ФНП → cache set с TTL 86400 → cached=false', async () => {
    const redis = makeRedisStub();
    const fnp = makeFnpClient({
      status: 'ok',
      pledges: [
        {
          pledgeId: 'P-1',
          pledgor: 'Иванов И. И.',
          pledgee: 'ПАО Банк',
          notary: 'Нотариус Н.',
          dateRegistered: '2024-01-02',
        },
      ],
    });
    const svc = makeService(redis, fnp);

    const res = await svc.byVin(VALID_VIN);
    expect(res.cached).toBe(false);
    expect(res.pledges).toHaveLength(1);
    expect(res.sources.fnp).toBe('ok');
    expect(res.sources.fssp).toBe('pending');

    expect(redis.set).toHaveBeenCalledWith(
      `report:vin:${VALID_VIN}`,
      expect.any(String),
      'EX',
      86400,
    );
  });

  it('cache hit → возвращает cached=true без вызова ФНП', async () => {
    const cachedPayload = JSON.stringify({
      query: { vin: VALID_VIN },
      pledges: [],
      executions: [],
      cached: false,
      fetchedAt: '2026-05-01T00:00:00.000Z',
      sources: { fnp: 'ok', fssp: 'pending' },
    });
    const redis = makeRedisStub({ [`report:vin:${VALID_VIN}`]: cachedPayload });
    const fnp = makeFnpClient({ status: 'ok', pledges: [] });
    const spy = fnp.searchByVin as unknown as ReturnType<typeof vi.fn>;
    const svc = makeService(redis, fnp);

    const res = await svc.byVin(VALID_VIN);
    expect(res.cached).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });

  it('ФНП unavailable → pledges=[], sources.fnp=unavailable, НЕ кэшируется', async () => {
    const redis = makeRedisStub();
    const fnp = makeFnpClient({ status: 'unavailable' });
    const svc = makeService(redis, fnp);

    const res = await svc.byVin(VALID_VIN);
    expect(res.pledges).toEqual([]);
    expect(res.sources.fnp).toBe('unavailable');
    expect(res.cached).toBe(false);
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('разные ключи для VIN и plate', async () => {
    const redis = makeRedisStub();
    const fnp = makeFnpClient({ status: 'ok', pledges: [] });
    const svc = makeService(redis, fnp);
    await svc.byVin(VALID_VIN);
    await svc.byPlate('A123BC77');
    const setMock = redis.set as unknown as ReturnType<typeof vi.fn>;
    const keys = setMock.mock.calls.map((c) => c[0]);
    expect(keys).toContain(`report:vin:${VALID_VIN}`);
    expect(keys).toContain('report:plate:A123BC77');
  });
});

describe('FnpClient — HTTP поведение', () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  function makeHttp(
    handler: (url: string) => Promise<{ ok: boolean; status: number; body: unknown }>,
  ): FnpHttpClient {
    fetchSpy = vi.fn(async (url: string) => {
      const res = await handler(url);
      return { ok: res.ok, status: res.status, json: async () => res.body };
    });
    return { fetch: fetchSpy } as unknown as FnpHttpClient;
  }

  beforeEach(() => {
    fetchSpy = vi.fn();
  });

  it('200 с items → распарсит список залогов', async () => {
    const client = new FnpClient();
    client._setTestDeps({
      httpClient: makeHttp(async () => ({
        ok: true,
        status: 200,
        body: {
          items: [
            {
              registrationNumber: '2024-001-123',
              pledgor: { fullName: 'Иванов И. И.' },
              pledgee: { fullName: 'ПАО Сбер' },
              notary: { fullName: 'Нотариус Н. Н.' },
              dateRegistration: '2024-01-02',
              dateUpdate: '2024-03-04',
            },
          ],
        },
      })),
    });
    const res = await client.searchByVin(VALID_VIN);
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.pledges).toHaveLength(1);
    expect(res.pledges[0]?.pledgeId).toBe('2024-001-123');
    expect(res.pledges[0]?.pledgor).toBe('Иванов И. И.');
    expect(res.pledges[0]?.dateUpdated).toBe('2024-03-04');
  });

  it('200 с пустым items → пустой массив, status=ok', async () => {
    const client = new FnpClient();
    client._setTestDeps({
      httpClient: makeHttp(async () => ({ ok: true, status: 200, body: { items: [] } })),
    });
    const res = await client.searchByVin(VALID_VIN);
    expect(res.status).toBe('ok');
    if (res.status === 'ok') expect(res.pledges).toEqual([]);
  });

  it('5xx → unavailable', async () => {
    const client = new FnpClient();
    client._setTestDeps({
      httpClient: makeHttp(async () => ({ ok: false, status: 503, body: {} })),
    });
    const res = await client.searchByVin(VALID_VIN);
    expect(res.status).toBe('unavailable');
  });

  it('сетевая ошибка → unavailable', async () => {
    const client = new FnpClient();
    client._setTestDeps({
      httpClient: {
        fetch: vi.fn(async () => {
          throw new Error('network down');
        }),
      },
    });
    const res = await client.searchByVin(VALID_VIN);
    expect(res.status).toBe('unavailable');
  });

  it('таймаут → unavailable', async () => {
    const client = new FnpClient();
    client._setTestDeps({
      timeoutMs: 10,
      httpClient: {
        fetch: vi.fn(async (_url, _init, signal) => {
          await new Promise<void>((resolve, reject) => {
            const t = setTimeout(resolve, 1000);
            signal.addEventListener('abort', () => {
              clearTimeout(t);
              const err = new Error('aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
          return { ok: true, status: 200, json: async () => ({}) };
        }),
      },
    });
    const res = await client.searchByVin(VALID_VIN);
    expect(res.status).toBe('unavailable');
  });
});
