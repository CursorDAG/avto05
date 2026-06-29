// [track-W12] Unit-тесты PartsService (vehicle-by-vin).

import { describe, expect, it, vi } from 'vitest';

import { PartsService } from '../parts.service.js';

function buildService(opts: {
  vin?: {
    vin?: string;
    manufacturer?: { name: string; country: string; source: 'wmi' | 'nhtsa' | 'both' };
    model?: string;
    year?: number;
  };
  vinThrows?: Error;
  brand?: { id: string } | null;
  model?: { id: string } | null;
  generation?: { id: string } | null;
}) {
  const decode = vi.fn();
  if (opts.vinThrows) decode.mockRejectedValue(opts.vinThrows);
  else
    decode.mockResolvedValue({
      vin: opts.vin?.vin ?? 'WBADT43452G296403',
      manufacturer: opts.vin?.manufacturer ?? {
        name: 'BMW',
        country: 'Germany',
        source: 'wmi',
      },
      model: opts.vin?.model,
      year: opts.vin?.year,
      enrichmentSource: 'wmi',
    });

  const brandFindFirst = vi.fn().mockResolvedValue(opts.brand ?? null);
  const modelFindFirst = vi.fn().mockResolvedValue(opts.model ?? null);
  const generationFindFirst = vi.fn().mockResolvedValue(opts.generation ?? null);

  const vin = { decode } as never;
  const prisma = {
    brand: { findFirst: brandFindFirst },
    model: { findFirst: modelFindFirst },
    generation: { findFirst: generationFindFirst },
  } as never;

  return {
    service: new PartsService(vin, prisma),
    decode,
    brandFindFirst,
    modelFindFirst,
    generationFindFirst,
  };
}

describe('PartsService.vehicleByVin', () => {
  it('возвращает brandId/modelId/generationId/year при полном совпадении', async () => {
    const { service } = buildService({
      vin: { manufacturer: { name: 'BMW', country: 'DE', source: 'wmi' }, model: 'X5', year: 2018 },
      brand: { id: 'brand-bmw' },
      model: { id: 'model-x5' },
      generation: { id: 'gen-f15' },
    });
    const res = await service.vehicleByVin('WBADT43452G296403');
    expect(res).toMatchObject({
      vin: 'WBADT43452G296403',
      brandId: 'brand-bmw',
      modelId: 'model-x5',
      generationId: 'gen-f15',
      year: 2018,
    });
  });

  it('404 если декодер вернул брэнд, но его нет в каталоге', async () => {
    const { service } = buildService({
      vin: { manufacturer: { name: 'NoSuchBrand', country: 'XX', source: 'wmi' }, year: 2020 },
      brand: null,
    });
    await expect(service.vehicleByVin('WBADT43452G296403')).rejects.toThrow(
      /not in the avto05 catalog/i,
    );
  });

  it('возвращает brandId и год, modelId=null если модель не найдена', async () => {
    const { service } = buildService({
      vin: { manufacturer: { name: 'BMW', country: 'DE', source: 'wmi' }, model: 'unknown', year: 2018 },
      brand: { id: 'brand-bmw' },
      model: null,
    });
    const res = await service.vehicleByVin('WBADT43452G296403');
    expect(res.brandId).toBe('brand-bmw');
    expect(res.modelId).toBeNull();
    expect(res.generationId).toBeNull();
    expect(res.year).toBe(2018);
  });

  it('пробрасывает ошибку VinService для невалидного VIN', async () => {
    const { service } = buildService({ vinThrows: new Error('VIN_INVALID') });
    await expect(service.vehicleByVin('bad')).rejects.toThrow(/VIN_INVALID/);
  });
});
