// [seed-photos] Идемпотентно прикрепляет локальные иллюстрации к демо-объявлениям.
// Нужен, когда база уже засеяна, а фото появились позже. Полный сид (dev.ts)
// делает то же самое, поэтому скрипт — только для «догнать без re-seed».
//
// Запуск: pnpm --filter @avto05/db exec tsx prisma/scripts/attach-seed-photos.ts

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PHOTOS: Array<{ title: string; image: string }> = [
  { title: 'Toyota Camry 2018, 2.5 AT', image: 'toyota-camry.jpg' },
  { title: 'LADA Vesta 2021, 1.6 MT', image: 'lada-vesta.jpg' },
  { title: 'Kia Rio 2019, 1.6 AT', image: 'kia-rio.jpg' },
  { title: 'Hyundai Creta 2020, 2.0 AT 4WD', image: 'hyundai-creta.jpg' },
  { title: 'BMW X5 2017, 3.0d AT', image: 'bmw-x5.jpg' },
  { title: 'Mercedes-Benz E-Class 2019, 2.0 AT', image: 'mercedes-e-class.jpg' },
  { title: 'LADA Niva Legend 2022, 1.7 MT', image: 'lada-niva.jpg' },
  { title: 'Haval Jolion 2023, 1.5 DCT', image: 'haval-jolion.jpg' },
];

async function main(): Promise<void> {
  let attached = 0;
  let skipped = 0;

  for (const p of PHOTOS) {
    const listing = await prisma.listing.findFirst({
      where: { title: p.title },
      select: { id: true, shortId: true },
    });
    if (!listing) {
      console.warn('[seed-photos] не найдено объявление:', p.title);
      continue;
    }
    const existing = await prisma.listingPhoto.count({ where: { listingId: listing.id } });
    if (existing > 0) {
      skipped += 1;
      continue;
    }
    await prisma.listingPhoto.create({
      data: {
        listingId: listing.id,
        url: `/seed/${p.image}`,
        thumbUrl: `/seed/${p.image}`,
        width: 1200,
        height: 900,
        sortOrder: 0,
        pHash: `seed-${listing.shortId}`,
      },
    });
    attached += 1;
  }

  console.log(`[seed-photos] attached=${attached} skipped=${skipped}`);
}

main()
  .catch((err: unknown) => {
    console.error('[seed-photos] failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
