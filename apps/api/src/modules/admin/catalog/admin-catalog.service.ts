// [admin-catalog] CRUD справочника марок/моделей/поколений/комплектаций.
//
// Единственный ручной путь наполнения каталога: импорт из внешних источников
// покрывает не всё (например, РФ-марки Lada/UAZ/GAZ и редкие поколения).
// Поэтому здесь важно не только создание, но и безопасное удаление: каскады в
// Prisma молча сносят поколения вместе с моделью, а SetNull-связи объявлений
// теряют ссылку на справочник. Оба случая запрещены — 409 с понятным текстом.
import {
  AdminBrandListQuery,
  AdminGenerationListQuery,
  AdminModelListQuery,
  AdminTrimListQuery,
  CreateBrandRequest,
  CreateGenerationRequest,
  CreateModelRequest,
  CreateTrimRequest,
  UpdateBrandRequest,
  UpdateGenerationRequest,
  UpdateModelRequest,
  UpdateTrimRequest,
} from '@avto05/validators';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { z } from 'zod';

import { Conflict, NotFound, Validation } from '../../../common/exceptions/http-problem.js';
import { CatalogService } from '../../catalog/catalog.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type BrandListQuery = z.infer<typeof AdminBrandListQuery>;
type ModelListQuery = z.infer<typeof AdminModelListQuery>;
type GenerationListQuery = z.infer<typeof AdminGenerationListQuery>;
type TrimListQuery = z.infer<typeof AdminTrimListQuery>;
type BrandCreate = z.infer<typeof CreateBrandRequest>;
type BrandUpdate = z.infer<typeof UpdateBrandRequest>;
type ModelCreate = z.infer<typeof CreateModelRequest>;
type ModelUpdate = z.infer<typeof UpdateModelRequest>;
type GenerationCreate = z.infer<typeof CreateGenerationRequest>;
type GenerationUpdate = z.infer<typeof UpdateGenerationRequest>;
type TrimCreate = z.infer<typeof CreateTrimRequest>;
type TrimUpdate = z.infer<typeof UpdateTrimRequest>;

export interface ActorMeta {
  ip: string;
  userAgent: string;
}

export interface ListResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

const brandSelect = {
  id: true,
  slug: true,
  name: true,
  logoUrl: true,
  popular: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { models: true, listings: true } },
} satisfies Prisma.BrandSelect;

const modelSelect = {
  id: true,
  brandId: true,
  slug: true,
  name: true,
  bodyTypes: true,
  createdAt: true,
  updatedAt: true,
  brand: { select: { slug: true, name: true } },
  _count: { select: { generations: true, listings: true } },
} satisfies Prisma.ModelSelect;

const generationSelect = {
  id: true,
  modelId: true,
  name: true,
  yearStart: true,
  yearEnd: true,
  imageUrl: true,
  createdAt: true,
  updatedAt: true,
  model: {
    select: {
      slug: true,
      name: true,
      brand: { select: { id: true, slug: true, name: true } },
    },
  },
  _count: { select: { trims: true, listings: true } },
} satisfies Prisma.GenerationSelect;

const trimSelect = {
  id: true,
  generationId: true,
  name: true,
  enginePower: true,
  engineVolume: true,
  fuelType: true,
  transmission: true,
  drive: true,
  createdAt: true,
  updatedAt: true,
  generation: {
    select: {
      name: true,
      model: {
        select: {
          id: true,
          slug: true,
          name: true,
          brand: { select: { id: true, slug: true, name: true } },
        },
      },
    },
  },
  _count: { select: { listings: true } },
} satisfies Prisma.TrimSelect;

type BrandRow = Prisma.BrandGetPayload<{ select: typeof brandSelect }>;
type ModelRow = Prisma.ModelGetPayload<{ select: typeof modelSelect }>;
type GenerationRow = Prisma.GenerationGetPayload<{ select: typeof generationSelect }>;
type TrimRow = Prisma.TrimGetPayload<{ select: typeof trimSelect }>;

function toBrandItem(row: BrandRow) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    logoUrl: row.logoUrl,
    popular: row.popular,
    sortOrder: row.sortOrder,
    modelsCount: row._count.models,
    listingsCount: row._count.listings,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toModelItem(row: ModelRow) {
  return {
    id: row.id,
    brandId: row.brandId,
    brandSlug: row.brand.slug,
    brandName: row.brand.name,
    slug: row.slug,
    name: row.name,
    bodyTypes: row.bodyTypes,
    generationsCount: row._count.generations,
    listingsCount: row._count.listings,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toGenerationItem(row: GenerationRow) {
  return {
    id: row.id,
    modelId: row.modelId,
    modelSlug: row.model.slug,
    modelName: row.model.name,
    brandId: row.model.brand.id,
    brandSlug: row.model.brand.slug,
    brandName: row.model.brand.name,
    name: row.name,
    yearStart: row.yearStart,
    yearEnd: row.yearEnd,
    imageUrl: row.imageUrl,
    trimsCount: row._count.trims,
    listingsCount: row._count.listings,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toTrimItem(row: TrimRow) {
  return {
    id: row.id,
    generationId: row.generationId,
    generationName: row.generation.name,
    modelId: row.generation.model.id,
    modelSlug: row.generation.model.slug,
    modelName: row.generation.model.name,
    brandId: row.generation.model.brand.id,
    brandSlug: row.generation.model.brand.slug,
    brandName: row.generation.model.brand.name,
    name: row.name,
    enginePower: row.enginePower,
    engineVolume: row.engineVolume,
    fuelType: row.fuelType,
    transmission: row.transmission,
    drive: row.drive,
    listingsCount: row._count.listings,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function pageOf<T>(items: T[], total: number, limit: number, offset: number): ListResult<T> {
  return { items, total, limit, offset };
}

function searchOr(q: string | undefined) {
  if (!q) return {};
  return {
    OR: [
      { name: { contains: q, mode: 'insensitive' as const } },
      { slug: { contains: q, mode: 'insensitive' as const } },
    ],
  };
}

function yearRangeError(yearStart: number, yearEnd: number | null | undefined): void {
  if (yearEnd !== null && yearEnd !== undefined && yearEnd < yearStart) {
    throw Validation('Год окончания выпуска не может быть раньше года начала.', [
      { path: 'yearEnd', code: 'custom', message: 'yearEnd должен быть >= yearStart' },
    ]);
  }
}

@Injectable()
export class AdminCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  // ---------------------------------------------------------------- brands

  async listBrands(query: BrandListQuery): Promise<ListResult<ReturnType<typeof toBrandItem>>> {
    const where: Prisma.BrandWhereInput = { ...searchOr(query.q) };
    const [rows, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        select: brandSelect,
        orderBy: [{ popular: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.brand.count({ where }),
    ]);
    return pageOf(rows.map(toBrandItem), total, query.limit, query.offset);
  }

  async getBrand(id: string) {
    const row = await this.prisma.brand.findUnique({ where: { id }, select: brandSelect });
    if (!row) throw NotFound('Бренд не найден.', { code: 'brand_not_found' });
    return toBrandItem(row);
  }

  async createBrand(actorId: string, input: BrandCreate, meta: ActorMeta) {
    await this.assertBrandSlugFree(input.slug);
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.brand.create({
        data: {
          slug: input.slug,
          name: input.name,
          logoUrl: input.logoUrl ?? null,
          popular: input.popular ?? false,
          sortOrder: input.sortOrder ?? 0,
        },
        select: brandSelect,
      });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.brand.create',
          targetType: 'Brand',
          targetId: row.id,
          payload: { slug: row.slug, name: row.name },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return row;
    });
    await this.catalog.invalidateCatalog();
    return toBrandItem(created);
  }

  async updateBrand(actorId: string, id: string, input: BrandUpdate, meta: ActorMeta) {
    const existing = await this.prisma.brand.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true },
    });
    if (!existing) throw NotFound('Бренд не найден.', { code: 'brand_not_found' });
    if (input.slug !== undefined) await this.assertBrandSlugFree(input.slug, id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.brand.update({
        where: { id },
        data: {
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
          ...(input.popular !== undefined ? { popular: input.popular } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        },
        select: brandSelect,
      });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.brand.update',
          targetType: 'Brand',
          targetId: row.id,
          payload: {
            before: { slug: existing.slug, name: existing.name },
            after: { slug: row.slug, name: row.name },
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return row;
    });
    await this.catalog.invalidateCatalog();
    return toBrandItem(updated);
  }

  async deleteBrand(actorId: string, id: string, meta: ActorMeta) {
    const brand = await this.prisma.brand.findUnique({
      where: { id },
      select: {
        id: true,
        slug: true,
        name: true,
        _count: { select: { models: true, listings: true, partCompat: true } },
      },
    });
    if (!brand) throw NotFound('Бренд не найден.', { code: 'brand_not_found' });
    if (brand._count.models > 0) {
      throw Conflict(
        `Нельзя удалить бренд «${brand.name}»: у него ${brand._count.models} модел(ей). Сначала удалите модели.`,
        { code: 'brand_has_models' },
      );
    }
    if (brand._count.listings > 0) {
      throw Conflict(`Нельзя удалить бренд «${brand.name}»: к нему привязаны объявления.`, {
        code: 'brand_has_listings',
      });
    }
    if (brand._count.partCompat > 0) {
      throw Conflict('Нельзя удалить бренд: он используется в совместимости запчастей.', {
        code: 'brand_has_part_compat',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.brand.delete({ where: { id } });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.brand.delete',
          targetType: 'Brand',
          targetId: id,
          payload: { slug: brand.slug, name: brand.name },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });
    await this.catalog.invalidateCatalog();
    return { ok: true as const };
  }

  // ---------------------------------------------------------------- models

  async listModels(query: ModelListQuery): Promise<ListResult<ReturnType<typeof toModelItem>>> {
    const where: Prisma.ModelWhereInput = {
      ...(query.brandId ? { brandId: query.brandId } : {}),
      ...searchOr(query.q),
    };
    const [rows, total] = await Promise.all([
      this.prisma.model.findMany({
        where,
        select: modelSelect,
        orderBy: { name: 'asc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.model.count({ where }),
    ]);
    return pageOf(rows.map(toModelItem), total, query.limit, query.offset);
  }

  async getModel(id: string) {
    const row = await this.prisma.model.findUnique({ where: { id }, select: modelSelect });
    if (!row) throw NotFound('Модель не найдена.', { code: 'model_not_found' });
    return toModelItem(row);
  }

  async createModel(actorId: string, input: ModelCreate, meta: ActorMeta) {
    await this.assertBrandExists(input.brandId);
    await this.assertModelSlugFree(input.brandId, input.slug);
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.model.create({
        data: {
          brandId: input.brandId,
          slug: input.slug,
          name: input.name,
          bodyTypes: input.bodyTypes,
        },
        select: modelSelect,
      });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.model.create',
          targetType: 'Model',
          targetId: row.id,
          payload: { brandId: row.brandId, slug: row.slug, name: row.name },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return row;
    });
    await this.catalog.invalidateCatalog();
    return toModelItem(created);
  }

  async updateModel(actorId: string, id: string, input: ModelUpdate, meta: ActorMeta) {
    const existing = await this.prisma.model.findUnique({
      where: { id },
      select: { id: true, brandId: true, slug: true, name: true },
    });
    if (!existing) throw NotFound('Модель не найдена.', { code: 'model_not_found' });

    const brandId = input.brandId ?? existing.brandId;
    if (input.brandId !== undefined) await this.assertBrandExists(input.brandId);
    if (input.slug !== undefined || input.brandId !== undefined) {
      await this.assertModelSlugFree(brandId, input.slug ?? existing.slug, id);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.model.update({
        where: { id },
        data: {
          ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.bodyTypes !== undefined ? { bodyTypes: input.bodyTypes } : {}),
        },
        select: modelSelect,
      });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.model.update',
          targetType: 'Model',
          targetId: row.id,
          payload: {
            before: { slug: existing.slug, name: existing.name },
            after: { slug: row.slug, name: row.name },
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return row;
    });
    await this.catalog.invalidateCatalog();
    return toModelItem(updated);
  }

  async deleteModel(actorId: string, id: string, meta: ActorMeta) {
    const model = await this.prisma.model.findUnique({
      where: { id },
      select: {
        id: true,
        slug: true,
        name: true,
        _count: { select: { generations: true, listings: true, partCompat: true } },
      },
    });
    if (!model) throw NotFound('Модель не найдена.', { code: 'model_not_found' });
    if (model._count.generations > 0) {
      throw Conflict(
        `Нельзя удалить модель «${model.name}»: у неё ${model._count.generations} поколени(й). Сначала удалите поколения.`,
        { code: 'model_has_generations' },
      );
    }
    if (model._count.listings > 0) {
      throw Conflict(`Нельзя удалить модель «${model.name}»: к ней привязаны объявления.`, {
        code: 'model_has_listings',
      });
    }
    if (model._count.partCompat > 0) {
      throw Conflict('Нельзя удалить модель: она используется в совместимости запчастей.', {
        code: 'model_has_part_compat',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.model.delete({ where: { id } });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.model.delete',
          targetType: 'Model',
          targetId: id,
          payload: { slug: model.slug, name: model.name },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });
    await this.catalog.invalidateCatalog();
    return { ok: true as const };
  }

  // ----------------------------------------------------------- generations

  async listGenerations(
    query: GenerationListQuery,
  ): Promise<ListResult<ReturnType<typeof toGenerationItem>>> {
    const where: Prisma.GenerationWhereInput = {
      ...(query.modelId ? { modelId: query.modelId } : {}),
      ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.generation.findMany({
        where,
        select: generationSelect,
        orderBy: [{ yearStart: 'desc' }, { name: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.generation.count({ where }),
    ]);
    return pageOf(rows.map(toGenerationItem), total, query.limit, query.offset);
  }

  async getGeneration(id: string) {
    const row = await this.prisma.generation.findUnique({
      where: { id },
      select: generationSelect,
    });
    if (!row) throw NotFound('Поколение не найдено.', { code: 'generation_not_found' });
    return toGenerationItem(row);
  }

  async createGeneration(actorId: string, input: GenerationCreate, meta: ActorMeta) {
    await this.assertModelExists(input.modelId);
    yearRangeError(input.yearStart, input.yearEnd);
    await this.assertGenerationNameFree(input.modelId, input.name);

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.generation.create({
        data: {
          modelId: input.modelId,
          name: input.name,
          yearStart: input.yearStart,
          yearEnd: input.yearEnd ?? null,
          imageUrl: input.imageUrl ?? null,
        },
        select: generationSelect,
      });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.generation.create',
          targetType: 'Generation',
          targetId: row.id,
          payload: {
            modelId: row.modelId,
            name: row.name,
            yearStart: row.yearStart,
            yearEnd: row.yearEnd,
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return row;
    });
    await this.catalog.invalidateCatalog();
    return toGenerationItem(created);
  }

  async updateGeneration(actorId: string, id: string, input: GenerationUpdate, meta: ActorMeta) {
    const existing = await this.prisma.generation.findUnique({
      where: { id },
      select: { id: true, modelId: true, name: true, yearStart: true, yearEnd: true },
    });
    if (!existing) throw NotFound('Поколение не найдено.', { code: 'generation_not_found' });

    const modelId = input.modelId ?? existing.modelId;
    const yearStart = input.yearStart ?? existing.yearStart;
    const yearEnd = input.yearEnd !== undefined ? input.yearEnd : existing.yearEnd;
    if (input.modelId !== undefined) await this.assertModelExists(input.modelId);
    yearRangeError(yearStart, yearEnd);
    if (input.name !== undefined || input.modelId !== undefined) {
      await this.assertGenerationNameFree(modelId, input.name ?? existing.name, id);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.generation.update({
        where: { id },
        data: {
          ...(input.modelId !== undefined ? { modelId: input.modelId } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.yearStart !== undefined ? { yearStart: input.yearStart } : {}),
          ...(input.yearEnd !== undefined ? { yearEnd: input.yearEnd } : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        },
        select: generationSelect,
      });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.generation.update',
          targetType: 'Generation',
          targetId: row.id,
          payload: {
            before: {
              modelId: existing.modelId,
              name: existing.name,
              yearStart: existing.yearStart,
              yearEnd: existing.yearEnd,
            },
            after: {
              modelId: row.modelId,
              name: row.name,
              yearStart: row.yearStart,
              yearEnd: row.yearEnd,
            },
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return row;
    });
    await this.catalog.invalidateCatalog();
    return toGenerationItem(updated);
  }

  async deleteGeneration(actorId: string, id: string, meta: ActorMeta) {
    const generation = await this.prisma.generation.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        _count: { select: { trims: true, listings: true, partCompat: true } },
      },
    });
    if (!generation) throw NotFound('Поколение не найдено.', { code: 'generation_not_found' });
    if (generation._count.trims > 0) {
      throw Conflict(
        `Нельзя удалить поколение «${generation.name}»: у него ${generation._count.trims} комплектаци(й). Сначала удалите комплектации.`,
        { code: 'generation_has_trims' },
      );
    }
    if (generation._count.listings > 0) {
      throw Conflict(
        `Нельзя удалить поколение «${generation.name}»: к нему привязаны объявления.`,
        { code: 'generation_has_listings' },
      );
    }
    if (generation._count.partCompat > 0) {
      throw Conflict('Нельзя удалить поколение: оно используется в совместимости запчастей.', {
        code: 'generation_has_part_compat',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.generation.delete({ where: { id } });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.generation.delete',
          targetType: 'Generation',
          targetId: id,
          payload: { name: generation.name },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });
    await this.catalog.invalidateCatalog();
    return { ok: true as const };
  }

  // ---------------------------------------------------------------- trims

  async listTrims(query: TrimListQuery): Promise<ListResult<ReturnType<typeof toTrimItem>>> {
    const where: Prisma.TrimWhereInput = {
      ...(query.generationId ? { generationId: query.generationId } : {}),
      ...(query.modelId ? { generation: { modelId: query.modelId } } : {}),
      ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.trim.findMany({
        where,
        select: trimSelect,
        orderBy: [{ engineVolume: 'asc' }, { enginePower: 'asc' }, { name: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.trim.count({ where }),
    ]);
    return pageOf(rows.map(toTrimItem), total, query.limit, query.offset);
  }

  async createTrim(actorId: string, input: TrimCreate, meta: ActorMeta) {
    await this.assertGenerationExists(input.generationId);
    await this.assertTrimNameFree(input.generationId, input.name);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.trim.create({
          data: {
            generationId: input.generationId,
            name: input.name,
            enginePower: input.enginePower ?? null,
            engineVolume: input.engineVolume ?? null,
            fuelType: input.fuelType,
            transmission: input.transmission,
            drive: input.drive,
          },
          select: trimSelect,
        });
        await tx.adminAction.create({
          data: {
            actorId,
            action: 'catalog.trim.create',
            targetType: 'Trim',
            targetId: row.id,
            payload: {
              generationId: row.generationId,
              name: row.name,
              fuelType: row.fuelType,
              transmission: row.transmission,
              drive: row.drive,
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return row;
      });
      await this.catalog.invalidateCatalog();
      return toTrimItem(created);
    } catch (err) {
      throw mapTrimUniqueError(err);
    }
  }

  async updateTrim(actorId: string, id: string, input: TrimUpdate, meta: ActorMeta) {
    const existing = await this.prisma.trim.findUnique({
      where: { id },
      select: {
        id: true,
        generationId: true,
        name: true,
        enginePower: true,
        engineVolume: true,
        fuelType: true,
        transmission: true,
        drive: true,
      },
    });
    if (!existing) throw NotFound('Комплектация не найдена.', { code: 'trim_not_found' });

    const generationId = input.generationId ?? existing.generationId;
    if (input.generationId !== undefined) await this.assertGenerationExists(input.generationId);
    if (input.name !== undefined || input.generationId !== undefined) {
      await this.assertTrimNameFree(generationId, input.name ?? existing.name, id);
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const row = await tx.trim.update({
          where: { id },
          data: {
            ...(input.generationId !== undefined ? { generationId: input.generationId } : {}),
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.enginePower !== undefined ? { enginePower: input.enginePower } : {}),
            ...(input.engineVolume !== undefined ? { engineVolume: input.engineVolume } : {}),
            ...(input.fuelType !== undefined ? { fuelType: input.fuelType } : {}),
            ...(input.transmission !== undefined ? { transmission: input.transmission } : {}),
            ...(input.drive !== undefined ? { drive: input.drive } : {}),
          },
          select: trimSelect,
        });
        await tx.adminAction.create({
          data: {
            actorId,
            action: 'catalog.trim.update',
            targetType: 'Trim',
            targetId: row.id,
            payload: {
              before: { name: existing.name },
              after: { name: row.name },
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return row;
      });
      await this.catalog.invalidateCatalog();
      return toTrimItem(updated);
    } catch (err) {
      throw mapTrimUniqueError(err);
    }
  }

  async deleteTrim(actorId: string, id: string, meta: ActorMeta) {
    const trim = await this.prisma.trim.findUnique({
      where: { id },
      select: { id: true, name: true, _count: { select: { listings: true } } },
    });
    if (!trim) throw NotFound('Комплектация не найдена.', { code: 'trim_not_found' });
    if (trim._count.listings > 0) {
      throw Conflict(`Нельзя удалить комплектацию «${trim.name}»: к ней привязаны объявления.`, {
        code: 'trim_has_listings',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.trim.delete({ where: { id } });
      await tx.adminAction.create({
        data: {
          actorId,
          action: 'catalog.trim.delete',
          targetType: 'Trim',
          targetId: id,
          payload: { name: trim.name },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });
    await this.catalog.invalidateCatalog();
    return { ok: true as const };
  }

  // ------------------------------------------------------------ assertions

  private async assertBrandExists(id: string): Promise<void> {
    const brand = await this.prisma.brand.findUnique({ where: { id }, select: { id: true } });
    if (!brand) throw NotFound('Бренд не найден.', { code: 'brand_not_found' });
  }

  private async assertModelExists(id: string): Promise<void> {
    const model = await this.prisma.model.findUnique({ where: { id }, select: { id: true } });
    if (!model) throw NotFound('Модель не найдена.', { code: 'model_not_found' });
  }

  private async assertGenerationExists(id: string): Promise<void> {
    const generation = await this.prisma.generation.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!generation) throw NotFound('Поколение не найдено.', { code: 'generation_not_found' });
  }

  private async assertBrandSlugFree(slug: string, exceptId?: string): Promise<void> {
    const existing = await this.prisma.brand.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing && existing.id !== exceptId) {
      throw Conflict('Бренд с таким slug уже существует.', { code: 'brand_slug_taken' });
    }
  }

  private async assertModelSlugFree(
    brandId: string,
    slug: string,
    exceptId?: string,
  ): Promise<void> {
    const existing = await this.prisma.model.findFirst({
      where: { brandId, slug, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (existing) {
      throw Conflict('У этого бренда уже есть модель с таким slug.', {
        code: 'model_slug_taken',
      });
    }
  }

  private async assertGenerationNameFree(
    modelId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const existing = await this.prisma.generation.findFirst({
      where: {
        modelId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw Conflict('У этой модели уже есть поколение с таким названием.', {
        code: 'generation_name_taken',
      });
    }
  }

  private async assertTrimNameFree(
    generationId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const existing = await this.prisma.trim.findFirst({
      where: {
        generationId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw Conflict('У этого поколения уже есть комплектация с таким названием.', {
        code: 'trim_name_taken',
      });
    }
  }
}

// Гонка двух админов: предварительная проверка прошла, а уникальный индекс БД
// (Trim @@unique([generationId, name])) уже занят. Отдаём тот же понятный 409.
function mapTrimUniqueError(err: unknown): never {
  if ((err as { code?: string }).code === 'P2002') {
    throw Conflict('У этого поколения уже есть комплектация с таким названием.', {
      code: 'trim_name_taken',
    });
  }
  throw err;
}
