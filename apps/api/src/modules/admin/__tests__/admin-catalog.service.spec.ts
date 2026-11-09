import { describe, expect, it, vi } from 'vitest';

import { AdminCatalogService } from '../catalog/admin-catalog.service.js';

const NOW = new Date('2026-11-01T00:00:00Z');

function build() {
  const brandRow = {
    id: 'b1',
    slug: 'lada',
    name: 'LADA',
    logoUrl: null,
    popular: false,
    sortOrder: 0,
    createdAt: NOW,
    updatedAt: NOW,
    _count: { models: 2, listings: 5 },
  };
  const modelRow = {
    id: 'm1',
    brandId: 'b1',
    slug: 'granta',
    name: 'Granta',
    bodyTypes: ['SEDAN'],
    createdAt: NOW,
    updatedAt: NOW,
    brand: { slug: 'lada', name: 'LADA' },
    _count: { generations: 1, listings: 3 },
  };
  const generationRow = {
    id: 'g1',
    modelId: 'm1',
    name: 'I',
    yearStart: 2018,
    yearEnd: 2024,
    imageUrl: null,
    createdAt: NOW,
    updatedAt: NOW,
    model: {
      slug: 'granta',
      name: 'Granta',
      brand: { id: 'b1', slug: 'lada', name: 'LADA' },
    },
    _count: { trims: 1, listings: 2 },
  };
  const trimRow = {
    id: 't1',
    generationId: 'g1',
    name: 'Comfort',
    enginePower: 106,
    engineVolume: 1.6,
    fuelType: 'PETROL',
    transmission: 'MANUAL',
    drive: 'FWD',
    createdAt: NOW,
    updatedAt: NOW,
    generation: {
      name: 'I',
      model: {
        id: 'm1',
        slug: 'granta',
        name: 'Granta',
        brand: { id: 'b1', slug: 'lada', name: 'LADA' },
      },
    },
    _count: { listings: 0 },
  };

  const prisma = {
    brand: {
      findMany: vi.fn().mockResolvedValue([brandRow]),
      count: vi.fn().mockResolvedValue(1),
      findUnique: vi.fn().mockResolvedValue({
        id: 'b1',
        slug: 'lada',
        name: 'LADA',
        _count: { models: 0, listings: 0, partCompat: 0 },
      }),
      create: vi.fn().mockResolvedValue(brandRow),
      update: vi.fn().mockResolvedValue(brandRow),
      delete: vi.fn().mockResolvedValue({}),
    },
    model: {
      findMany: vi.fn().mockResolvedValue([modelRow]),
      count: vi.fn().mockResolvedValue(1),
      findUnique: vi.fn().mockResolvedValue({ id: 'm1', brandId: 'b1' }),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(modelRow),
      update: vi.fn().mockResolvedValue(modelRow),
      delete: vi.fn().mockResolvedValue({}),
    },
    generation: {
      findMany: vi.fn().mockResolvedValue([generationRow]),
      count: vi.fn().mockResolvedValue(1),
      findUnique: vi.fn().mockResolvedValue({
        id: 'g1',
        modelId: 'm1',
        name: 'I',
        yearStart: 2018,
        yearEnd: null,
        _count: { trims: 0, listings: 0, partCompat: 0 },
      }),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(generationRow),
      update: vi.fn().mockResolvedValue(generationRow),
      delete: vi.fn().mockResolvedValue({}),
    },
    trim: {
      findMany: vi.fn().mockResolvedValue([trimRow]),
      count: vi.fn().mockResolvedValue(1),
      findUnique: vi.fn().mockResolvedValue({ id: 't1', name: 'Comfort' }),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(trimRow),
      update: vi.fn().mockResolvedValue(trimRow),
      delete: vi.fn().mockResolvedValue({}),
    },
    adminAction: { create: vi.fn().mockResolvedValue({}) },
  };

  const withTransaction = Object.assign(prisma, {
    $transaction: vi.fn(async (arg: ((tx: unknown) => Promise<unknown>) | Promise<unknown>[]) => {
      if (typeof arg === 'function') return arg(withTransaction);
      return Promise.all(arg);
    }),
  });

  const catalog = { invalidateCatalog: vi.fn().mockResolvedValue(undefined) };

  const service = new AdminCatalogService(withTransaction as never, catalog as never);

  return { service, prisma: withTransaction, catalog };
}

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };
const listQuery = { limit: 50, offset: 0 };

describe('AdminCatalogService.listBrands', () => {
  it('маппит бренд со счётчиками моделей и объявлений', async () => {
    const { service } = build();

    const res = await service.listBrands(listQuery);

    expect(res).toMatchObject({ total: 1, limit: 50, offset: 0 });
    expect(res.items[0]).toMatchObject({
      id: 'b1',
      slug: 'lada',
      modelsCount: 2,
      listingsCount: 5,
    });
  });

  it('маппит модель с именем бренда', async () => {
    const { service } = build();

    const res = await service.listModels({ ...listQuery, brandId: 'b1' });

    expect(res.items[0]).toMatchObject({
      id: 'm1',
      brandId: 'b1',
      brandName: 'LADA',
      generationsCount: 1,
    });
  });
});

describe('AdminCatalogService.createBrand', () => {
  it('запрещает занятый slug (409 brand_slug_taken)', async () => {
    const { service, prisma } = build();
    prisma.brand.findUnique.mockResolvedValue({ id: 'other', slug: 'lada' });

    await expect(
      service.createBrand('admin-1', { slug: 'lada', name: 'LADA' }, meta),
    ).rejects.toMatchObject({ response: { status: 409, code: 'brand_slug_taken' } });
  });

  it('создаёт бренд, пишет audit-log и сбрасывает кеш', async () => {
    const { service, prisma, catalog } = build();
    prisma.brand.findUnique.mockResolvedValue(null);

    const res = await service.createBrand(
      'admin-1',
      { slug: 'lada', name: 'LADA', popular: true },
      meta,
    );

    expect(res).toMatchObject({ id: 'b1', slug: 'lada' });
    expect(prisma.brand.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ slug: 'lada', name: 'LADA', popular: true }),
      }),
    );
    expect(prisma.adminAction.create.mock.calls[0]![0].data).toMatchObject({
      action: 'catalog.brand.create',
      targetType: 'Brand',
      targetId: 'b1',
      actorId: 'admin-1',
    });
    expect(catalog.invalidateCatalog).toHaveBeenCalledOnce();
  });
});

describe('AdminCatalogService.updateBrand', () => {
  it('404 на несуществующий бренд', async () => {
    const { service, prisma } = build();
    prisma.brand.findUnique.mockResolvedValue(null);

    await expect(service.updateBrand('admin-1', 'nope', { name: 'X' }, meta)).rejects.toMatchObject(
      { response: { status: 404, code: 'brand_not_found' } },
    );
  });

  it('409 brand_slug_taken, если slug занят другим брендом', async () => {
    const { service, prisma } = build();
    prisma.brand.findUnique
      .mockResolvedValueOnce({ id: 'b1', slug: 'lada', name: 'LADA' })
      .mockResolvedValueOnce({ id: 'b2', slug: 'vaz' });

    await expect(service.updateBrand('admin-1', 'b1', { slug: 'vaz' }, meta)).rejects.toMatchObject(
      { response: { status: 409, code: 'brand_slug_taken' } },
    );
  });

  it('обновляет бренд и сбрасывает кеш', async () => {
    const { service, catalog } = build();

    await service.updateBrand('admin-1', 'b1', { name: 'LADA (ВАЗ)' }, meta);

    expect(catalog.invalidateCatalog).toHaveBeenCalledOnce();
  });
});

describe('AdminCatalogService.deleteBrand', () => {
  it('409 brand_has_models, если есть модели', async () => {
    const { service, prisma } = build();
    prisma.brand.findUnique.mockResolvedValue({
      id: 'b1',
      slug: 'lada',
      name: 'LADA',
      _count: { models: 2, listings: 0, partCompat: 0 },
    });

    await expect(service.deleteBrand('admin-1', 'b1', meta)).rejects.toMatchObject({
      response: { status: 409, code: 'brand_has_models' },
    });
    expect(prisma.brand.delete).not.toHaveBeenCalled();
  });

  it('409 brand_has_listings, если есть объявления', async () => {
    const { service, prisma } = build();
    prisma.brand.findUnique.mockResolvedValue({
      id: 'b1',
      slug: 'lada',
      name: 'LADA',
      _count: { models: 0, listings: 3, partCompat: 0 },
    });

    await expect(service.deleteBrand('admin-1', 'b1', meta)).rejects.toMatchObject({
      response: { status: 409, code: 'brand_has_listings' },
    });
  });

  it('удаляет пустой бренд и пишет audit-log', async () => {
    const { service, prisma, catalog } = build();

    const res = await service.deleteBrand('admin-1', 'b1', meta);

    expect(res).toEqual({ ok: true });
    expect(prisma.brand.delete).toHaveBeenCalledWith({ where: { id: 'b1' } });
    expect(prisma.adminAction.create.mock.calls[0]![0].data).toMatchObject({
      action: 'catalog.brand.delete',
      targetId: 'b1',
    });
    expect(catalog.invalidateCatalog).toHaveBeenCalledOnce();
  });
});

describe('AdminCatalogService.createModel', () => {
  it('404, если бренд не найден', async () => {
    const { service, prisma } = build();
    prisma.brand.findUnique.mockResolvedValue(null);

    await expect(
      service.createModel(
        'admin-1',
        { brandId: 'nope', slug: 'granta', name: 'Granta', bodyTypes: ['SEDAN'] },
        meta,
      ),
    ).rejects.toMatchObject({ response: { status: 404, code: 'brand_not_found' } });
  });

  it('409 model_slug_taken внутри бренда', async () => {
    const { service, prisma } = build();
    prisma.model.findFirst.mockResolvedValue({ id: 'm2' });

    await expect(
      service.createModel(
        'admin-1',
        { brandId: 'b1', slug: 'granta', name: 'Granta', bodyTypes: ['SEDAN'] },
        meta,
      ),
    ).rejects.toMatchObject({ response: { status: 409, code: 'model_slug_taken' } });
  });

  it('создаёт модель и сбрасывает кеш', async () => {
    const { service, prisma, catalog } = build();

    const res = await service.createModel(
      'admin-1',
      { brandId: 'b1', slug: 'granta', name: 'Granta', bodyTypes: ['SEDAN', 'LIFTBACK'] },
      meta,
    );

    expect(res).toMatchObject({ id: 'm1', brandName: 'LADA' });
    expect(prisma.model.create.mock.calls[0]![0].data.bodyTypes).toEqual(['SEDAN', 'LIFTBACK']);
    expect(catalog.invalidateCatalog).toHaveBeenCalledOnce();
  });
});

describe('AdminCatalogService.deleteModel', () => {
  it('409 model_has_generations', async () => {
    const { service, prisma } = build();
    prisma.model.findUnique.mockResolvedValue({
      id: 'm1',
      slug: 'granta',
      name: 'Granta',
      _count: { generations: 1, listings: 0, partCompat: 0 },
    });

    await expect(service.deleteModel('admin-1', 'm1', meta)).rejects.toMatchObject({
      response: { status: 409, code: 'model_has_generations' },
    });
  });
});

describe('AdminCatalogService generations', () => {
  it('409 generation_name_taken для дубля в модели', async () => {
    const { service, prisma } = build();
    prisma.generation.findFirst.mockResolvedValue({ id: 'g2' });

    await expect(
      service.createGeneration('admin-1', { modelId: 'm1', name: 'I', yearStart: 2018 }, meta),
    ).rejects.toMatchObject({ response: { status: 409, code: 'generation_name_taken' } });
  });

  it('422, если yearEnd < yearStart', async () => {
    const { service } = build();

    await expect(
      service.createGeneration(
        'admin-1',
        { modelId: 'm1', name: 'I', yearStart: 2020, yearEnd: 2019 },
        meta,
      ),
    ).rejects.toMatchObject({ response: { status: 422 } });
  });

  it('422 на обновлении учитывает существующий yearStart', async () => {
    const { service, prisma } = build();
    prisma.generation.findUnique.mockResolvedValue({
      id: 'g1',
      modelId: 'm1',
      name: 'I',
      yearStart: 2020,
      yearEnd: null,
    });

    await expect(
      service.updateGeneration('admin-1', 'g1', { yearEnd: 2019 }, meta),
    ).rejects.toMatchObject({ response: { status: 422 } });
  });

  it('создаёт поколение и сбрасывает кеш', async () => {
    const { service, catalog } = build();

    const res = await service.createGeneration(
      'admin-1',
      { modelId: 'm1', name: 'I', yearStart: 2018, yearEnd: 2024 },
      meta,
    );

    expect(res).toMatchObject({ id: 'g1', modelName: 'Granta', brandName: 'LADA' });
    expect(catalog.invalidateCatalog).toHaveBeenCalledOnce();
  });

  it('409 generation_has_trims при удалении', async () => {
    const { service, prisma } = build();
    prisma.generation.findUnique.mockResolvedValue({
      id: 'g1',
      name: 'I',
      _count: { trims: 2, listings: 0, partCompat: 0 },
    });

    await expect(service.deleteGeneration('admin-1', 'g1', meta)).rejects.toMatchObject({
      response: { status: 409, code: 'generation_has_trims' },
    });
  });
});

describe('AdminCatalogService trims', () => {
  it('409 trim_name_taken для дубля в поколении', async () => {
    const { service, prisma } = build();
    prisma.trim.findFirst.mockResolvedValue({ id: 't2' });

    await expect(
      service.createTrim(
        'admin-1',
        {
          generationId: 'g1',
          name: 'Comfort',
          fuelType: 'PETROL',
          transmission: 'MANUAL',
          drive: 'FWD',
        },
        meta,
      ),
    ).rejects.toMatchObject({ response: { status: 409, code: 'trim_name_taken' } });
  });

  it('создаёт комплектацию и сбрасывает кеш', async () => {
    const { service, catalog } = build();

    const res = await service.createTrim(
      'admin-1',
      {
        generationId: 'g1',
        name: 'Comfort',
        enginePower: 106,
        engineVolume: 1.6,
        fuelType: 'PETROL',
        transmission: 'MANUAL',
        drive: 'FWD',
      },
      meta,
    );

    expect(res).toMatchObject({ id: 't1', generationId: 'g1', modelSlug: 'granta' });
    expect(catalog.invalidateCatalog).toHaveBeenCalledOnce();
  });

  it('маппит гонку уникального индекса (P2002) в 409 trim_name_taken', async () => {
    const { service, prisma } = build();
    prisma.trim.update.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.updateTrim('admin-1', 't1', { name: 'Comfort' }, meta),
    ).rejects.toMatchObject({ response: { status: 409, code: 'trim_name_taken' } });
  });

  it('409 trim_has_listings при удалении', async () => {
    const { service, prisma } = build();
    prisma.trim.findUnique.mockResolvedValue({
      id: 't1',
      name: 'Comfort',
      _count: { listings: 1 },
    });

    await expect(service.deleteTrim('admin-1', 't1', meta)).rejects.toMatchObject({
      response: { status: 409, code: 'trim_has_listings' },
    });
  });
});
