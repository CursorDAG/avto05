// Production seed script - plain Node.js (no tsx needed)
const { PrismaClient, BodyType, DriveType, FuelType, ListingStatus, Transmission, UserRole, UserStatus } = require('@prisma/client');

const prisma = new PrismaClient();

const PASSWORD_HASH = '$argon2id$v=19$m=19456,t=2,p=1$4AIyh97ZIc0asmFlW+VafA$sD1vmP9kLyFM8G1wFm9dHY5RovLAZSd6u3aVH1oHu/8';

const DEMO_LISTINGS = [
  { brandSlug: 'toyota', modelSlug: 'camry', cityName: 'Махачкала', title: 'Toyota Camry 2018, 2.5 AT', price: 1850000, year: 2018, mileage: 95000, bodyType: 'SEDAN', fuelType: 'PETROL', transmission: 'AUTOMATIC', drive: 'FWD', color: 'Чёрный' },
  { brandSlug: 'lada', modelSlug: 'vesta', cityName: 'Каспийск', title: 'LADA Vesta 2021, 1.6 MT', price: 1100000, year: 2021, mileage: 45000, bodyType: 'SEDAN', fuelType: 'PETROL', transmission: 'MANUAL', drive: 'FWD', color: 'Белый' },
  { brandSlug: 'kia', modelSlug: 'rio', cityName: 'Дербент', title: 'Kia Rio 2019, 1.6 AT', price: 980000, year: 2019, mileage: 72000, bodyType: 'SEDAN', fuelType: 'PETROL', transmission: 'AUTOMATIC', drive: 'FWD', color: 'Серебристый' },
  { brandSlug: 'hyundai', modelSlug: 'creta', cityName: 'Хасавюрт', title: 'Hyundai Creta 2020, 2.0 AT 4WD', price: 1650000, year: 2020, mileage: 60000, bodyType: 'CROSSOVER', fuelType: 'PETROL', transmission: 'AUTOMATIC', drive: 'AWD', color: 'Синий' },
  { brandSlug: 'bmw', modelSlug: 'x5', cityName: 'Грозный', title: 'BMW X5 2017, 3.0d AT', price: 3450000, year: 2017, mileage: 130000, bodyType: 'SUV', fuelType: 'DIESEL', transmission: 'AUTOMATIC', drive: 'AWD', color: 'Чёрный' },
  { brandSlug: 'mercedes-benz', modelSlug: 'e-class', cityName: 'Нальчик', title: 'Mercedes-Benz E-Class 2019, 2.0 AT', price: 3100000, year: 2019, mileage: 80000, bodyType: 'SEDAN', fuelType: 'PETROL', transmission: 'AUTOMATIC', drive: 'RWD', color: 'Белый' },
  { brandSlug: 'lada', modelSlug: 'niva', cityName: 'Владикавказ', title: 'LADA Niva Legend 2022, 1.7 MT', price: 750000, year: 2022, mileage: 22000, bodyType: 'SUV', fuelType: 'PETROL', transmission: 'MANUAL', drive: 'AWD', color: 'Зелёный' },
  { brandSlug: 'haval', modelSlug: 'jolion', cityName: 'Ставрополь', title: 'Haval Jolion 2023, 1.5 DCT', price: 1990000, year: 2023, mileage: 18000, bodyType: 'CROSSOVER', fuelType: 'PETROL', transmission: 'ROBOT', drive: 'FWD', color: 'Красный' },
];

function shortId(idx) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let n = idx + 1000;
  let out = '';
  for (let i = 0; i < 8; i++) {
    out = chars[n % chars.length] + out;
    n = Math.floor(n / chars.length) + 1;
  }
  return out;
}

async function main() {
  console.log('[seed-prod] start');
  
  await prisma.moderationConfig.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, premoderationEnabled: true, newUserPremoderationCount: 3, autoApproveScoreBelow: 0.2, autoRejectScoreAbove: 0.9, perCategory: {}, stopWords: [], blacklistedPhones: [], blacklistedEmails: [], blacklistedIps: [] },
  });

  const carsUsed = await prisma.category.upsert({
    where: { slug: 'cars-used' },
    update: {},
    create: { slug: 'cars-used', name: 'Автомобили с пробегом', attributesSchema: { type: 'object', properties: {} }, isActive: true, sortOrder: 10 },
  });

  await prisma.category.upsert({
    where: { slug: 'cars-new' },
    update: {},
    create: { slug: 'cars-new', name: 'Новые автомобили', attributesSchema: { type: 'object', properties: {} }, isActive: true, sortOrder: 0 },
  });

  // [contract-change 2026-10-29] «Автосервисы» — новая корневая категория.
  await prisma.category.upsert({
    where: { slug: 'services' },
    update: {},
    create: { slug: 'services', name: 'Автосервисы', attributesSchema: { type: 'object', properties: {} }, isActive: true, sortOrder: 30 },
  });

  const usersDef = [
    { email: 'admin@avto05.ru', name: 'Admin', role: 'ADMIN' },
    { email: 'moderator@avto05.ru', name: 'Moderator', role: 'MODERATOR' },
    { email: 'user@avto05.ru', name: 'Demo User', role: 'USER' },
  ];

  const userRecords = [];
  for (const u of usersDef) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { role: u.role, name: u.name, status: 'ACTIVE' },
      create: { email: u.email, name: u.name, role: u.role, status: 'ACTIVE', passwordHash: PASSWORD_HASH, emailVerifiedAt: new Date() },
    });
    userRecords.push({ email: u.email, id: user.id });
  }

  const demoUser = userRecords.find(u => u.email === 'user@avto05.ru');

  for (let i = 0; i < DEMO_LISTINGS.length; i++) {
    const d = DEMO_LISTINGS[i];
    const brand = await prisma.brand.findUnique({ where: { slug: d.brandSlug } });
    if (!brand) { console.log(`[skip] brand not found: ${d.brandSlug}`); continue; }
    
    const model = await prisma.model.findUnique({ where: { brandId_slug: { brandId: brand.id, slug: d.modelSlug } } });
    if (!model) { console.log(`[skip] model not found: ${d.modelSlug}`); continue; }
    
    const city = await prisma.city.findFirst({ where: { name: d.cityName }, include: { region: true } });
    if (!city) { console.log(`[skip] city not found: ${d.cityName}`); continue; }

    const listingShortId = shortId(i);
    const existing = await prisma.listing.findUnique({ where: { shortId: listingShortId } });
    if (existing) { console.log(`[skip] listing exists: ${listingShortId}`); continue; }

    await prisma.listing.create({
      data: {
        shortId: listingShortId,
        authorId: demoUser.id,
        categoryId: carsUsed.id,
        brandId: brand.id,
        brandName: brand.name,
        modelId: model.id,
        modelName: model.name,
        title: d.title,
        description: `${d.title}. Машина в отличном состоянии, один владелец, ПТС оригинал.`,
        price: d.price,
        year: d.year,
        mileage: d.mileage,
        bodyType: d.bodyType,
        fuelType: d.fuelType,
        transmission: d.transmission,
        drive: d.drive,
        color: d.color,
        condition: 'USED',
        regionId: city.regionId,
        regionName: city.region.name,
        cityId: city.id,
        cityName: city.name,
        attributes: {},
        status: 'PUBLISHED',
        publishedAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      },
    });
    console.log(`[created] ${d.title}`);
  }

  console.log('[seed-prod] done');
}

main()
  .catch(err => { console.error('[seed-prod] failed:', err); process.exit(1); })
  .finally(() => prisma.$disconnect());
