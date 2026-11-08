// Импорт CSV-датасетов каталога в PostgreSQL через Prisma. Идемпотентен:
//
// - Brand:      upsert by `slug`.
// - Model:      upsert by (brandId, slug).
// - Generation: upsert by (modelId, name) — `name` это natural key («XV70», «Mk1»).
//
// Перед импортом запускает validate-catalog. Если хоть одна ошибка — fail-fast.
// Запуск второй раз = no-op (отслеживается в тестах, см. __tests__).

import { BodyType, type PrismaClient } from '@prisma/client';
import { pathToFileURL } from 'node:url';

import { loadDataset, validate, type CatalogDataset } from './validate-catalog.js';

interface ImportSummary {
  brands: { created: number; updated: number };
  models: { created: number; updated: number };
  generations: { created: number; updated: number };
  regions: { created: number; updated: number };
  cities: { created: number; updated: number };
}

function emptySummary(): ImportSummary {
  return {
    brands: { created: 0, updated: 0 },
    models: { created: 0, updated: 0 },
    generations: { created: 0, updated: 0 },
    regions: { created: 0, updated: 0 },
    cities: { created: 0, updated: 0 },
  };
}

function parseBodyTypes(csv: string): BodyType[] {
  return csv
    .split(/\s*\|\s*/)
    .filter(Boolean)
    .map((s) => s as BodyType);
}

type SettlementTypeT =
  | 'CITY'
  | 'TOWN'
  | 'PGT'
  | 'VILLAGE'
  | 'SELO'
  | 'AUL'
  | 'STANITSA'
  | 'KHUTOR';

function parseSettlementType(s: string | undefined): SettlementTypeT {
  const t = (s ?? '').trim().toUpperCase() as SettlementTypeT;
  const known: ReadonlySet<SettlementTypeT> = new Set([
    'CITY',
    'TOWN',
    'PGT',
    'VILLAGE',
    'SELO',
    'AUL',
    'STANITSA',
    'KHUTOR',
  ]);
  return known.has(t) ? t : 'CITY';
}

function parseYear(s: string): number | null {
  const t = s.trim();
  if (t === '') return null;
  return Number(t);
}

const POPULAR_BRAND_SLUGS = new Set([
  'lada',
  'toyota',
  'hyundai',
  'kia',
  'volkswagen',
  'renault',
  'nissan',
  'bmw',
  'mercedes-benz',
  'audi',
  'haval',
  'chery',
  'geely',
  'changan',
  'mitsubishi',
  'skoda',
  'mazda',
  'ford',
  'honda',
  'lexus',
]);

export async function importCatalog(
  prisma: PrismaClient,
  dataset?: CatalogDataset,
): Promise<ImportSummary> {
  const data = dataset ?? loadDataset();
  const issues = validate(data);
  if (issues.length > 0) {
    throw new Error(
      `[import-catalog] dataset has ${issues.length} validation issue(s); aborting. Запусти pnpm validate:catalog для деталей.`,
    );
  }

  const summary = emptySummary();

  // ---- Brands ----
  const brandIdBySlug = new Map<string, string>();
  for (let i = 0; i < data.brands.length; i++) {
    const b = data.brands[i]!;
    const existed = await prisma.brand.findUnique({ where: { slug: b.slug }, select: { id: true } });
    const brand = await prisma.brand.upsert({
      where: { slug: b.slug },
      update: {
        name: b.name_ru,
        popular: POPULAR_BRAND_SLUGS.has(b.slug),
        sortOrder: i,
      },
      create: {
        slug: b.slug,
        name: b.name_ru,
        popular: POPULAR_BRAND_SLUGS.has(b.slug),
        sortOrder: i,
      },
      select: { id: true },
    });
    brandIdBySlug.set(b.slug, brand.id);
    if (existed) summary.brands.updated++;
    else summary.brands.created++;
  }

  // ---- Models ----
  const modelIdByKey = new Map<string, string>();
  for (const m of data.models) {
    const brandId = brandIdBySlug.get(m.brand_slug);
    if (!brandId) continue;
    const existed = await prisma.model.findUnique({
      where: { brandId_slug: { brandId, slug: m.slug } },
      select: { id: true },
    });
    const model = await prisma.model.upsert({
      where: { brandId_slug: { brandId, slug: m.slug } },
      update: {
        name: m.name,
        bodyTypes: parseBodyTypes(m.body_types_csv),
      },
      create: {
        brandId,
        slug: m.slug,
        name: m.name,
        bodyTypes: parseBodyTypes(m.body_types_csv),
      },
      select: { id: true },
    });
    modelIdByKey.set(`${m.brand_slug}/${m.slug}`, model.id);
    if (existed) summary.models.updated++;
    else summary.models.created++;
  }

  // ---- Generations ----
  // У Generation нет уникального ключа в schema.prisma, поэтому upsert делаем
  // через find + create/update на пару (modelId, name).
  for (const g of data.generations) {
    const modelId = modelIdByKey.get(`${g.brand_slug}/${g.model_slug}`);
    if (!modelId) continue;
    const existing = await prisma.generation.findFirst({
      where: { modelId, name: g.name },
      select: { id: true },
    });
    const yearStart = parseYear(g.year_start);
    const yearEnd = parseYear(g.year_end);
    if (yearStart === null) continue;

    if (existing) {
      await prisma.generation.update({
        where: { id: existing.id },
        data: { yearStart, yearEnd },
      });
      summary.generations.updated++;
    } else {
      await prisma.generation.create({
        data: { modelId, name: g.name, yearStart, yearEnd },
      });
      summary.generations.created++;
    }
  }

  // ---- Regions ----
  const regionIdByIso = new Map<string, string>();
  for (const r of data.regions) {
    const existed = await prisma.region.findUnique({ where: { iso: r.iso }, select: { id: true } });
    const priorityWeight =
      r.priority_weight !== undefined && r.priority_weight.trim() !== ''
        ? Number(r.priority_weight)
        : 0;
    const region = await prisma.region.upsert({
      where: { iso: r.iso },
      update: { name: r.name, priorityWeight },
      create: { iso: r.iso, name: r.name, priorityWeight },
      select: { id: true },
    });
    regionIdByIso.set(r.iso, region.id);
    if (existed) summary.regions.updated++;
    else summary.regions.created++;
  }

  // ---- Cities ----
  for (const c of data.cities) {
    const regionId = regionIdByIso.get(c.region_iso);
    if (!regionId) continue;
    const lat = Number(c.lat);
    const lng = Number(c.lng);
    const population = c.population.trim() === '' ? null : Number(c.population);
    const popular = c.popular === 'true';
    const type = parseSettlementType(c.type);

    const existing = await prisma.city.findFirst({
      where: { regionId, name: c.name },
      select: { id: true },
    });
    if (existing) {
      await prisma.city.update({
        where: { id: existing.id },
        data: { lat, lng, population, popular, type },
      });
      summary.cities.updated++;
    } else {
      await prisma.city.create({
        data: { regionId, name: c.name, lat, lng, population, popular, type },
      });
      summary.cities.created++;
    }
  }

  return summary;
}

async function main(): Promise<void> {
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const summary = await importCatalog(prisma);
    console.log('[import-catalog] done', summary);
  } finally {
    await prisma.$disconnect();
  }
}

// pathToFileURL, а не склейка строк: на Windows import.meta.url даёт
// file:///D:/..., а ручная склейка — file://D:/..., и main() молча не запускался.
const entry = process.argv[1];
const isMain = entry !== undefined && import.meta.url === pathToFileURL(entry).href;
if (isMain) {
  main().catch((err: unknown) => {
    console.error('[import-catalog] failed:', err);
    process.exit(1);
  });
}
