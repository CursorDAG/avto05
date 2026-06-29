import type { GibddLinksResponseDto, VinDecodeResponseDto, VinReportResponseDto } from '@avto05/types';
import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { GibddService } from '../../gibdd/gibdd.service.js';
import { ReportService } from '../../report/report.service.js';
import { VinService } from '../../vin/vin.service.js';
import { VehicleService } from '../vehicle.service.js';

const VALID_VIN = 'WBADT43452G296403';

function makeVinStub(impl: (vin: string) => Promise<VinDecodeResponseDto>): VinService {
  const stub = { decode: vi.fn(impl) };
  return stub as unknown as VinService;
}

function makeReportStub(impl: (vin: string) => Promise<VinReportResponseDto>): ReportService {
  const stub = { byVin: vi.fn(impl) };
  return stub as unknown as ReportService;
}

function makeGibddStub(impl: (vin: string) => GibddLinksResponseDto): GibddService {
  const stub = { links: vi.fn(impl) };
  return stub as unknown as GibddService;
}

function okVin(): VinDecodeResponseDto {
  return {
    vin: VALID_VIN,
    manufacturer: { name: 'BMW', country: 'Germany', source: 'both' },
    model: '7 Series',
    year: 2002,
    enrichmentSource: 'both',
  };
}

function okReport(overrides: Partial<VinReportResponseDto> = {}): VinReportResponseDto {
  return {
    query: { vin: VALID_VIN },
    pledges: [
      {
        pledgeId: '2024-001',
        pledgor: 'Иванов И. И.',
        pledgee: 'ПАО Сбер',
        notary: 'Нотариус Н.',
        dateRegistered: '2024-01-02',
      },
    ],
    executions: [],
    cached: false,
    fetchedAt: '2026-05-02T00:00:00.000Z',
    sources: { fnp: 'ok', fssp: 'pending' },
    ...overrides,
  };
}

function okGibdd(): GibddLinksResponseDto {
  return {
    vin: VALID_VIN,
    checks: [
      {
        id: 'history',
        title: 'История регистраций',
        description: 'x',
        deepLink: 'https://xn--90adear.xn--p1ai/check/auto',
        requiresUserCaptcha: true,
      },
      {
        id: 'accidents',
        title: 'Участие в ДТП',
        description: 'x',
        deepLink: 'https://xn--90adear.xn--p1ai/check/auto',
        requiresUserCaptcha: true,
      },
      {
        id: 'wanted',
        title: 'Розыск',
        description: 'x',
        deepLink: 'https://xn--90adear.xn--p1ai/check/auto',
        requiresUserCaptcha: true,
      },
      {
        id: 'restrictions',
        title: 'Ограничения',
        description: 'x',
        deepLink: 'https://xn--90adear.xn--p1ai/check/auto',
        requiresUserCaptcha: true,
      },
    ],
    meta: { source: 'гибдд.рф (official public service)', free: true, ourCost: 0 },
  };
}

describe('VehicleService.byVin', () => {
  it('все 3 источника отвечают — корректный merge', async () => {
    const svc = new VehicleService(
      makeVinStub(async () => okVin()),
      makeReportStub(async () => okReport()),
      makeGibddStub(() => okGibdd()),
    );

    const res = await svc.byVin(VALID_VIN);

    expect(res.vin).toBe(VALID_VIN);
    expect(res.vehicle).not.toBeNull();
    expect(res.vehicle?.manufacturer.name).toBe('BMW');
    expect(res.pledges).toHaveLength(1);
    expect(res.executions).toEqual([]);
    expect(res.externalChecks).toHaveLength(4);
    expect(res.sources).toEqual({ vin: 'ok', fnp: 'ok', fssp: 'pending', gibdd: 'ok' });
    expect(res.cached).toBe(false);
    expect(res.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('cached=true если под-отчёт пришёл из кэша', async () => {
    const svc = new VehicleService(
      makeVinStub(async () => okVin()),
      makeReportStub(async () => okReport({ cached: true })),
      makeGibddStub(() => okGibdd()),
    );

    const res = await svc.byVin(VALID_VIN);
    expect(res.cached).toBe(true);
  });

  it('O1 упал (timeout) → vehicle=null, sources.vin=unavailable, остальные ok', async () => {
    const svc = new VehicleService(
      makeVinStub(async () => {
        throw new Error('NHTSA timeout');
      }),
      makeReportStub(async () => okReport()),
      makeGibddStub(() => okGibdd()),
    );

    const res = await svc.byVin(VALID_VIN);

    expect(res.vehicle).toBeNull();
    expect(res.sources.vin).toBe('unavailable');
    expect(res.sources.fnp).toBe('ok');
    expect(res.sources.gibdd).toBe('ok');
    expect(res.pledges).toHaveLength(1);
    expect(res.externalChecks).toHaveLength(4);
  });

  it('O2 5xx → pledges=[], sources.fnp=unavailable, остальные ok', async () => {
    const svc = new VehicleService(
      makeVinStub(async () => okVin()),
      makeReportStub(async () =>
        okReport({ pledges: [], sources: { fnp: 'unavailable', fssp: 'pending' } }),
      ),
      makeGibddStub(() => okGibdd()),
    );

    const res = await svc.byVin(VALID_VIN);

    expect(res.pledges).toEqual([]);
    expect(res.sources.fnp).toBe('unavailable');
    expect(res.sources.vin).toBe('ok');
    expect(res.vehicle).not.toBeNull();
    expect(res.externalChecks).toHaveLength(4);
  });

  it('O2 бросил исключение → pledges=[], sources.fnp=unavailable', async () => {
    const svc = new VehicleService(
      makeVinStub(async () => okVin()),
      makeReportStub(async () => {
        throw new Error('redis down + fnp 500');
      }),
      makeGibddStub(() => okGibdd()),
    );

    const res = await svc.byVin(VALID_VIN);

    expect(res.pledges).toEqual([]);
    expect(res.sources.fnp).toBe('unavailable');
  });

  it('O3 всегда возвращает 4 deep-link’а', async () => {
    const svc = new VehicleService(
      makeVinStub(async () => okVin()),
      makeReportStub(async () => okReport()),
      makeGibddStub(() => okGibdd()),
    );

    const res = await svc.byVin(VALID_VIN);
    expect(res.externalChecks.map((c) => c.id).sort()).toEqual(
      ['accidents', 'history', 'restrictions', 'wanted'],
    );
  });

  it('все источники упали → 503', async () => {
    const svc = new VehicleService(
      makeVinStub(async () => {
        throw new Error('nhtsa down');
      }),
      makeReportStub(async () =>
        okReport({ pledges: [], sources: { fnp: 'unavailable', fssp: 'pending' } }),
      ),
      makeGibddStub(() => {
        throw new Error('gibdd crashed');
      }),
    );

    await expect(svc.byVin(VALID_VIN)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
