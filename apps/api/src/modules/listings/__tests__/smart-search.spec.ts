import { describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../prisma/prisma.service.js';
import { SmartSearchService } from '../smart-search.service.js';

const BRANDS = [
  { id: 'b-lada', name: 'LADA (ВАЗ)' },
  { id: 'b-toyota', name: 'Toyota' },
];
const MODELS = [
  { id: 'm-vesta', name: 'Vesta', brandId: 'b-lada', brand: { name: 'LADA (ВАЗ)' } },
  { id: 'm-priora', name: 'Priora', brandId: 'b-lada', brand: { name: 'LADA (ВАЗ)' } },
  { id: 'm-camry', name: 'Camry', brandId: 'b-toyota', brand: { name: 'Toyota' } },
];
const CITIES = [
  { id: 'c-mk', name: 'Махачкала', lat: 42.98, lng: 47.5 },
  { id: 'c-kas', name: 'Каспийск', lat: 42.89, lng: 47.63 },
  { id: 'c-der', name: 'Дербент', lat: 42.06, lng: 48.29 },
];

function makePrisma(): PrismaService {
  return {
    brand: { findMany: vi.fn(async () => BRANDS) },
    model: { findMany: vi.fn(async () => MODELS) },
    city: { findMany: vi.fn(async () => CITIES) },
  } as unknown as PrismaService;
}

describe('SmartSearchService.parseIntent', () => {
  it('распознаёт модель в кириллице («приора» → Priora)', async () => {
    const svc = new SmartSearchService(makePrisma());
    const intent = await svc.parseIntent('приора');
    expect(intent.model?.name).toBe('Priora');
    expect(intent.brand?.name).toBe('LADA (ВАЗ)');
    expect(intent.text).toBeNull();
  });

  it('отделяет год от модели («приора 2012»)', async () => {
    const svc = new SmartSearchService(makePrisma());
    const intent = await svc.parseIntent('приора 2012');
    expect(intent.model?.name).toBe('Priora');
    expect(intent.year).toBe(2012);
  });

  it('распознаёт город, модель и год вместе', async () => {
    const svc = new SmartSearchService(makePrisma());
    const intent = await svc.parseIntent('махачкала приора 2012');
    expect(intent.city?.name).toBe('Махачкала');
    expect(intent.model?.name).toBe('Priora');
    expect(intent.year).toBe(2012);
  });

  it('не считает годом номер модели (2107 вне диапазона)', async () => {
    const svc = new SmartSearchService(makePrisma());
    const intent = await svc.parseIntent('2107');
    expect(intent.year).toBeNull();
  });

  it('оставляет нераспознанный текст в text', async () => {
    const svc = new SmartSearchService(makePrisma());
    const intent = await svc.parseIntent('срочно продам');
    expect(intent.text).toBe('срочно продам');
    expect(intent.model).toBeNull();
  });
});

describe('SmartSearchService.search — каскад', () => {
  function makeService(rowsByCall: Array<Array<Record<string, unknown>>>) {
    const findMany = vi.fn();
    for (const rows of rowsByCall) findMany.mockResolvedValueOnce(rows);
    findMany.mockResolvedValue([]);
    const prisma = {
      brand: { findMany: vi.fn(async () => BRANDS) },
      model: { findMany: vi.fn(async () => MODELS) },
      city: { findMany: vi.fn(async () => CITIES) },
      listing: { findMany, groupBy: vi.fn(async () => [{ cityId: 'c-kas' }]) },
    } as unknown as PrismaService;
    return { svc: new SmartSearchService(prisma), findMany };
  }

  const row = (id: string, cityId: string, cityName: string) => ({
    id,
    shortId: id.toUpperCase(),
    title: `Тестовое объявление ${id}`,
    description: 'описание',
    price: '100000.00',
    currency: 'RUB',
    status: 'PUBLISHED',
    kind: 'VEHICLE',
    year: 2021,
    mileage: 10000,
    bodyType: 'SEDAN',
    fuelType: 'PETROL',
    transmission: 'MANUAL',
    drive: 'FWD',
    vehicleAccounting: 'RU',
    brandId: 'b-lada',
    brandName: 'LADA (ВАЗ)',
    modelId: 'm-vesta',
    modelName: 'Vesta',
    regionId: 'r-1',
    regionName: 'Дагестан',
    cityId,
    cityName,
    isNegotiable: false,
    promotions: [],
    publishedAt: new Date('2026-01-01'),
    createdAt: new Date('2026-01-01'),
    photos: [],
  });

  it('отдаёт EXACT, когда модель и год совпали', async () => {
    const { svc } = makeService([[row('l1', 'c-kas', 'Каспийск')]]);
    const res = await svc.search('веста 2021', 20);
    expect(res.match).toBe('EXACT');
    expect(res.items).toHaveLength(1);
  });

  it('ослабляет до марки, когда модели нет («приора» → другие LADA)', async () => {
    // первая ступень (модель+год) пуста, вторая (модель) пуста, третья (марка) — нет
    const { svc } = makeService([[], [], [row('l1', 'c-kas', 'Каспийск')]]);
    const res = await svc.search('приора 2012', 20);
    expect(res.match).toBe('OTHER_BRAND');
    expect(res.items[0]?.cityName).toBe('Каспийск');
  });

  it('сортирует по удалённости от запрошенного города', async () => {
    const { svc } = makeService([
      [],
      [],
      [row('far', 'c-der', 'Дербент'), row('near', 'c-kas', 'Каспийск')],
    ]);
    const res = await svc.search('махачкала приора 2012', 20);
    expect(res.items.map((i) => i.cityName)).toEqual(['Каспийск', 'Дербент']);
  });

  it('возвращает NOTHING, если не нашлось ничего', async () => {
    const { svc } = makeService([]);
    const res = await svc.search('абракадабра', 20);
    expect(res.match).toBe('NOTHING');
    expect(res.items).toEqual([]);
  });
});
