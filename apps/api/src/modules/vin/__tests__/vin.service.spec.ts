import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { VinService, type NhtsaHttpClient } from '../vin.service.js';

function makeClient(
  handler: (url: string) => Promise<{ ok: boolean; status: number; body: unknown }>,
): NhtsaHttpClient {
  return {
    fetch: vi.fn(async (url: string) => {
      const res = await handler(url);
      return {
        ok: res.ok,
        status: res.status,
        json: async () => res.body,
      };
    }),
  };
}

function emptyNhtsa(): { ok: boolean; status: number; body: unknown } {
  return { ok: true, status: 200, body: { Results: [] } };
}

function makeNhtsaOk(variables: Record<string, string>): {
  ok: boolean;
  status: number;
  body: unknown;
} {
  return {
    ok: true,
    status: 200,
    body: {
      Results: Object.entries(variables).map(([Variable, Value]) => ({ Variable, Value })),
    },
  };
}

describe('VinService.decode — валидация', () => {
  it('400 при VIN != 17 символов', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    await expect(svc.decode('WBADT43452G29640')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('400 при запрещённой букве I', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    await expect(svc.decode('WBIDT43452G296403')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('400 при запрещённой букве O', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    await expect(svc.decode('WBAOT43452G296403')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('400 при запрещённой букве Q', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    await expect(svc.decode('WBAQT43452G296403')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('trim + uppercase приводит входной VIN к каноничному виду', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    const result = await svc.decode('  wbadt43452g296403  ');
    expect(result.vin).toBe('WBADT43452G296403');
  });
});

describe('VinService.decode — WMI lookup', () => {
  it('распознаёт BMW по префиксу WBA', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    const res = await svc.decode('WBADT43452G296403');
    expect(res.manufacturer.name).toBe('BMW');
    expect(res.manufacturer.country).toBe('Germany');
    expect(res.manufacturer.source).toBe('wmi');
    expect(res.enrichmentSource).toBe('wmi');
  });

  it('распознаёт Toyota по префиксу JTD', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    const res = await svc.decode('JTDKN3DU8A1234567');
    expect(res.manufacturer.name).toBe('Toyota');
    expect(res.manufacturer.country).toBe('Japan');
  });

  it('распознаёт Lada по префиксу XTA', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    const res = await svc.decode('XTA21102020123456');
    expect(res.manufacturer.name).toBe('Lada');
    expect(res.manufacturer.country).toBe('Russia');
  });

  it('распознаёт Fiat по префиксу ZFA', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    const res = await svc.decode('ZFA31200000001234');
    expect(res.manufacturer.name).toBe('Fiat');
    expect(res.manufacturer.country).toBe('Italy');
  });

  it('400 если VIN не в WMI и NHTSA пустой', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    await expect(svc.decode('00000000000000000')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('VinService.decode — NHTSA enrichment', () => {
  it('сливает WMI (производитель) и NHTSA (модель/год/двигатель), source=both', async () => {
    const svc = new VinService();
    svc._setTestDeps({
      httpClient: makeClient(async () =>
        makeNhtsaOk({
          Make: 'BMW',
          Model: '330i',
          'Model Year': '2002',
          'Plant Country': 'GERMANY',
          'Engine Number of Cylinders': '6',
          'Fuel Type - Primary': 'Gasoline',
        }),
      ),
    });
    const res = await svc.decode('WBADT43452G296403');
    expect(res.manufacturer.source).toBe('both');
    expect(res.manufacturer.name).toBe('BMW');
    expect(res.manufacturer.country).toBe('Germany'); // WMI приоритет
    expect(res.model).toBe('330i');
    expect(res.year).toBe(2002);
    expect(res.engine?.cylinders).toBe(6);
    expect(res.engine?.fuelType).toBe('Gasoline');
    expect(res.enrichmentSource).toBe('both');
  });

  it('источник = only wmi, если NHTSA вернул 5xx', async () => {
    const svc = new VinService();
    svc._setTestDeps({
      httpClient: makeClient(async () => ({ ok: false, status: 503, body: {} })),
    });
    const res = await svc.decode('WBADT43452G296403');
    expect(res.manufacturer.source).toBe('wmi');
    expect(res.enrichmentSource).toBe('wmi');
    expect(res.model).toBeUndefined();
  });

  it('источник = only wmi, если NHTSA вызвал сетевую ошибку', async () => {
    const svc = new VinService();
    svc._setTestDeps({
      httpClient: makeClient(async () => {
        throw new Error('network down');
      }),
    });
    const res = await svc.decode('WBADT43452G296403');
    expect(res.manufacturer.source).toBe('wmi');
    expect(res.enrichmentSource).toBe('wmi');
  });

  it('таймаут NHTSA → fallback на WMI', async () => {
    const svc = new VinService();
    svc._setTestDeps({
      timeoutMs: 10,
      httpClient: {
        fetch: vi.fn(async (_url, signal) => {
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
    const res = await svc.decode('WBADT43452G296403');
    expect(res.enrichmentSource).toBe('wmi');
  });

  it('если WMI нет, а NHTSA ответил — source=nhtsa', async () => {
    const svc = new VinService();
    svc._setTestDeps({
      httpClient: makeClient(async () =>
        makeNhtsaOk({
          Make: 'OKA',
          Model: '1111',
          'Model Year': '2005',
          'Plant Country': 'RUSSIA',
        }),
      ),
    });
    const res = await svc.decode('00000000000000000');
    expect(res.manufacturer.source).toBe('nhtsa');
    expect(res.manufacturer.name).toBe('Oka');
    expect(res.manufacturer.country).toBe('Russia');
    expect(res.model).toBe('1111');
    expect(res.year).toBe(2005);
  });
});

describe('VinService.decode — расшифровка года из VIN', () => {
  it('выводит год из 10-й позиции когда NHTSA не дал Model Year', async () => {
    const svc = new VinService();
    svc._setTestDeps({ httpClient: makeClient(async () => emptyNhtsa()) });
    // 7-я позиция — цифра ('3'), значит старый цикл 1980-2009.
    // 10-я позиция '2' = 2002.
    const res = await svc.decode('WBADT43452G296403');
    expect(res.year).toBe(2002);
  });
});
