import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../prisma/prisma.service.js';
import { CategoryService } from '../category.service.js';

function makePrisma(stubs: unknown): PrismaService {
  return stubs as PrismaService;
}

const row = (overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> => ({
  id: 'c-auto',
  parentId: null,
  slug: 'cars-used',
  name: 'Автомобили с пробегом',
  iconUrl: null,
  isActive: true,
  sortOrder: 0,
  attributesSchema: { type: 'object', properties: {} },
  ...overrides,
});

describe('CategoryService.getTree', () => {
  it('строит дерево из плоского списка, корни упорядочены по sortOrder/name', async () => {
    const findMany = vi.fn(async () => [
      row(),
      row({ id: 'c-moto', slug: 'moto', name: 'Мото', sortOrder: 1 }),
      row({ id: 'c-bmw', slug: 'bmw', name: 'BMW', parentId: 'c-auto', sortOrder: 5 }),
      row({ id: 'c-lada', slug: 'lada', name: 'Lada', parentId: 'c-auto', sortOrder: 1 }),
    ]);
    const svc = new CategoryService(makePrisma({ category: { findMany } }));

    const result = await svc.getTree(false);

    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.slug).toBe('cars-used');
    expect(result.items[1]?.slug).toBe('moto');
    expect(result.items[0]?.children.map((c) => c.slug)).toEqual(['lada', 'bmw']);
    expect(result.etag).toMatch(/^W\/".+"$/);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  it('includeInactive=true снимает фильтр по isActive', async () => {
    const findMany = vi.fn(async () => []);
    const svc = new CategoryService(makePrisma({ category: { findMany } }));

    await svc.getTree(true);

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
  });

  it('узел с parentId, которого нет в выборке, становится корнем (не теряется)', async () => {
    const findMany = vi.fn(async () => [row({ parentId: 'missing' })]);
    const svc = new CategoryService(makePrisma({ category: { findMany } }));

    const result = await svc.getTree(false);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.slug).toBe('cars-used');
  });
});

describe('CategoryService.getBySlug', () => {
  it('возвращает детали с нормализованной JSON Schema', async () => {
    const schema = {
      type: 'object',
      properties: {
        mileage: { type: 'integer', minimum: 0 },
        bodyType: { type: 'string', enum: ['SEDAN', 'SUV'] },
      },
      required: ['mileage'],
    };
    const findUnique = vi.fn(async () => row({ attributesSchema: schema }));
    const svc = new CategoryService(makePrisma({ category: { findUnique } }));

    const result = await svc.getBySlug('cars-used');

    expect(result.items.slug).toBe('cars-used');
    expect(result.items.attributesSchema).toEqual(schema);
    expect(result.etag).toMatch(/^W\/".+"$/);
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { slug: 'cars-used' } }));
  });

  it('404 когда категории нет', async () => {
    const findUnique = vi.fn(async () => null);
    const svc = new CategoryService(makePrisma({ category: { findUnique } }));

    await expect(svc.getBySlug('none')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('мусор в attributesSchema отдаётся как пустая схема, 500 не кидаем', async () => {
    const findUnique = vi.fn(async () => row({ attributesSchema: { garbage: true } }));
    const svc = new CategoryService(makePrisma({ category: { findUnique } }));

    const result = await svc.getBySlug('cars-used');

    expect(result.items.attributesSchema).toEqual({ type: 'object', properties: {} });
  });
});

describe('CategoryService.getSchema', () => {
  it('возвращает только slug + schema', async () => {
    const schema = { type: 'object', properties: { vin: { type: 'string' } } };
    const findUnique = vi.fn(async () => ({ slug: 'cars-used', attributesSchema: schema }));
    const svc = new CategoryService(makePrisma({ category: { findUnique } }));

    const result = await svc.getSchema('cars-used');

    expect(result.items).toEqual({ slug: 'cars-used', schema });
  });

  it('404 когда категории нет', async () => {
    const findUnique = vi.fn(async () => null);
    const svc = new CategoryService(makePrisma({ category: { findUnique } }));

    await expect(svc.getSchema('none')).rejects.toBeInstanceOf(NotFoundException);
  });
});
