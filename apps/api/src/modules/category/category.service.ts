// [track-P] CategoryService — обслуживает /categories/* эндпоинты.
// Дерево и детали собираются из одной модели Category (foundation Phase 0).

import { createHash } from 'node:crypto';

import type {
  CategoryDetailDto,
  CategoryJsonSchemaDto,
  CategoryNodeDto,
} from '@avto05/types';
import { CategoryJsonSchema } from '@avto05/validators';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

type Cached<T> = { items: T; etag: string };

function etagOf(payload: unknown): string {
  const hash = createHash('sha1').update(JSON.stringify(payload)).digest('base64url');
  return `W/"${hash}"`;
}

interface CategoryRow {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  iconUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  attributesSchema: unknown;
}

const EMPTY_SCHEMA: CategoryJsonSchemaDto = { type: 'object', properties: {} };

function normalizeSchema(raw: unknown): CategoryJsonSchemaDto {
  // attributesSchema хранится как Json; валидируем структурно, иначе отдаём
  // пустую схему — клиент гарантированно получит валидный JSON Schema.
  const parsed = CategoryJsonSchema.safeParse(raw);
  return parsed.success ? parsed.data : EMPTY_SCHEMA;
}

function buildTree(rows: CategoryRow[]): CategoryNodeDto[] {
  const byId = new Map<string, CategoryNodeDto>();
  for (const r of rows) {
    byId.set(r.id, {
      id: r.id,
      parentId: r.parentId,
      slug: r.slug,
      name: r.name,
      iconUrl: r.iconUrl,
      isActive: r.isActive,
      sortOrder: r.sortOrder,
      children: [],
    });
  }
  const roots: CategoryNodeDto[] = [];
  for (const r of rows) {
    const node = byId.get(r.id)!;
    if (r.parentId && byId.has(r.parentId)) {
      byId.get(r.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const sortRec = (nodes: CategoryNodeDto[]): void => {
    nodes.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ru'));
    for (const n of nodes) sortRec(n.children);
  };
  sortRec(roots);
  return roots;
}

@Injectable()
export class CategoryService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getTree(includeInactive: boolean): Promise<Cached<CategoryNodeDto[]>> {
    const rows = (await this.prisma.category.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        parentId: true,
        slug: true,
        name: true,
        iconUrl: true,
        isActive: true,
        sortOrder: true,
        attributesSchema: true,
      },
    })) as CategoryRow[];
    const items = buildTree(rows);
    return { items, etag: etagOf(items) };
  }

  async getBySlug(slug: string): Promise<Cached<CategoryDetailDto>> {
    const row = (await this.prisma.category.findUnique({
      where: { slug },
      select: {
        id: true,
        parentId: true,
        slug: true,
        name: true,
        iconUrl: true,
        isActive: true,
        sortOrder: true,
        attributesSchema: true,
      },
    })) as CategoryRow | null;
    if (!row) throw new NotFoundException('Category not found');

    const detail: CategoryDetailDto = {
      id: row.id,
      parentId: row.parentId,
      slug: row.slug,
      name: row.name,
      iconUrl: row.iconUrl,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      attributesSchema: normalizeSchema(row.attributesSchema),
    };
    return { items: detail, etag: etagOf(detail) };
  }

  async getSchema(slug: string): Promise<Cached<{ slug: string; schema: CategoryJsonSchemaDto }>> {
    const row = await this.prisma.category.findUnique({
      where: { slug },
      select: { slug: true, attributesSchema: true },
    });
    if (!row) throw new NotFoundException('Category not found');

    const payload = { slug: row.slug, schema: normalizeSchema(row.attributesSchema) };
    return { items: payload, etag: etagOf(payload) };
  }
}
