import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';

const prisma = new PrismaClient();
const catalogPath = process.argv[2]
  ? new URL(process.argv[2], 'file:///')
  : new URL('../data/chinese-catalog.json', import.meta.url);
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

function norm(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function chunk(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function main() {
  const brandBySlug = new Map();
  const maxBrand = await prisma.brand.aggregate({ _max: { sortOrder: true } });
  let nextBrandOrder = (maxBrand._max.sortOrder ?? 0) + 1;

  for (const brand of catalog.brands) {
    const row = await prisma.brand.upsert({
      where: { slug: brand.slug },
      update: { name: brand.name },
      create: { slug: brand.slug, name: brand.name, sortOrder: nextBrandOrder++ },
      select: { id: true, slug: true, name: true },
    });
    brandBySlug.set(row.slug, row);
  }

  const brandIds = [...brandBySlug.values()].map((b) => b.id);
  const existingModels = await prisma.model.findMany({
    where: { brandId: { in: brandIds } },
    select: {
      id: true,
      brandId: true,
      slug: true,
      name: true,
      bodyTypes: true,
    },
  });
  const modelByName = new Map();
  const modelBySlug = new Map();
  for (const model of existingModels) {
    modelByName.set(`${model.brandId}|${norm(model.name)}`, model);
    modelBySlug.set(`${model.brandId}|${model.slug}`, model);
  }

  let createdModels = 0;
  let updatedModels = 0;
  let createdGenerations = 0;
  let createdTrims = 0;

  for (const item of catalog.models) {
    const brand = brandBySlug.get(item.brandSlug);
    if (!brand) continue;
    let model = modelByName.get(`${brand.id}|${norm(item.name)}`);
    if (!model) {
      model = modelBySlug.get(`${brand.id}|${item.slug}`);
    }
    if (model) {
      updatedModels++;
      if (model.bodyTypes.length === 0 && item.bodyTypes.length > 0) {
        await prisma.model.update({
          where: { id: model.id },
          data: { bodyTypes: item.bodyTypes },
        });
      }
    } else {
      let slug = item.slug;
      let probe = modelBySlug.get(`${brand.id}|${slug}`);
      let suffix = 2;
      while (probe) {
        slug = `${item.slug}-${suffix++}`;
        probe = modelBySlug.get(`${brand.id}|${slug}`);
      }
      model = await prisma.model.create({
        data: {
          brandId: brand.id,
          slug,
          name: item.name,
          bodyTypes: item.bodyTypes,
        },
        select: { id: true, brandId: true, slug: true, name: true, bodyTypes: true },
      });
      modelByName.set(`${brand.id}|${norm(model.name)}`, model);
      modelBySlug.set(`${brand.id}|${model.slug}`, model);
      createdModels++;
    }

    for (const generation of item.generations) {
      let gen = await prisma.generation.findFirst({
        where: { modelId: model.id, name: generation.name },
        select: { id: true, yearStart: true, yearEnd: true },
      });
      if (!gen) {
        gen = await prisma.generation.create({
          data: {
            modelId: model.id,
            name: generation.name,
            yearStart: generation.yearStart,
            yearEnd: generation.yearEnd,
          },
          select: { id: true, yearStart: true, yearEnd: true },
        });
        createdGenerations++;
      } else if (gen.yearStart !== generation.yearStart) {
        await prisma.generation.update({
          where: { id: gen.id },
          data: { yearStart: generation.yearStart, yearEnd: generation.yearEnd },
        });
      }

      const rows = generation.trims.map((trim) => ({
        generationId: gen.id,
        name: trim.name,
        enginePower: trim.enginePower ?? null,
        engineVolume: trim.engineVolume ?? null,
        fuelType: trim.fuelType,
        transmission: trim.transmission,
        drive: trim.drive,
      }));
      for (const part of chunk(rows, 500)) {
        const result = await prisma.trim.createMany({ data: part, skipDuplicates: true });
        createdTrims += result.count;
      }
    }
  }

  console.log(
    JSON.stringify({
      brands: catalog.brands.length,
      models: catalog.models.length,
      createdModels,
      updatedModels,
      createdGenerations,
      createdTrims,
    }),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
