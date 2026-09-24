import {
  BodyType,
  DriveType,
  FuelType,
  ListingStatus,
  PrismaClient,
  Transmission,
  UserRole,
  UserStatus,
} from '@prisma/client';

import { importCatalog } from '../../scripts/import-catalog.js';
import { seedPartsCategories } from './parts-categories.js';

const prisma = new PrismaClient();

// Тестовый пароль: password123
const PASSWORD_HASH_PLACEHOLDER =
  '$argon2id$v=19$m=19456,t=2,p=1$4AIyh97ZIc0asmFlW+VafA$sD1vmP9kLyFM8G1wFm9dHY5RovLAZSd6u3aVH1oHu/8';

interface DemoListing {
  brandSlug: string;
  modelSlug: string;
  cityName: string;
  title: string;
  price: number;
  year: number;
  mileage: number;
  bodyType: BodyType;
  fuelType: FuelType;
  transmission: Transmission;
  drive: DriveType;
  color: string;
}

const DEMO_LISTINGS: DemoListing[] = [
  {
    brandSlug: 'toyota',
    modelSlug: 'camry',
    cityName: 'Махачкала',
    title: 'Toyota Camry 2018, 2.5 AT',
    price: 1850000,
    year: 2018,
    mileage: 95000,
    bodyType: BodyType.SEDAN,
    fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC,
    drive: DriveType.FWD,
    color: 'Чёрный',
  },
  {
    brandSlug: 'lada',
    modelSlug: 'vesta',
    cityName: 'Каспийск',
    title: 'LADA Vesta 2021, 1.6 MT',
    price: 1100000,
    year: 2021,
    mileage: 45000,
    bodyType: BodyType.SEDAN,
    fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL,
    drive: DriveType.FWD,
    color: 'Белый',
  },
  {
    brandSlug: 'kia',
    modelSlug: 'rio',
    cityName: 'Дербент',
    title: 'Kia Rio 2019, 1.6 AT',
    price: 980000,
    year: 2019,
    mileage: 72000,
    bodyType: BodyType.SEDAN,
    fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC,
    drive: DriveType.FWD,
    color: 'Серебристый',
  },
  {
    brandSlug: 'hyundai',
    modelSlug: 'creta',
    cityName: 'Хасавюрт',
    title: 'Hyundai Creta 2020, 2.0 AT 4WD',
    price: 1650000,
    year: 2020,
    mileage: 60000,
    bodyType: BodyType.CROSSOVER,
    fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC,
    drive: DriveType.AWD,
    color: 'Синий',
  },
  {
    brandSlug: 'bmw',
    modelSlug: 'x5',
    cityName: 'Грозный',
    title: 'BMW X5 2017, 3.0d AT',
    price: 3450000,
    year: 2017,
    mileage: 130000,
    bodyType: BodyType.SUV,
    fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC,
    drive: DriveType.AWD,
    color: 'Чёрный',
  },
  {
    brandSlug: 'mercedes-benz',
    modelSlug: 'e-class',
    cityName: 'Нальчик',
    title: 'Mercedes-Benz E-Class 2019, 2.0 AT',
    price: 3100000,
    year: 2019,
    mileage: 80000,
    bodyType: BodyType.SEDAN,
    fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC,
    drive: DriveType.RWD,
    color: 'Белый',
  },
  {
    brandSlug: 'lada',
    modelSlug: 'niva',
    cityName: 'Владикавказ',
    title: 'LADA Niva Legend 2022, 1.7 MT',
    price: 750000,
    year: 2022,
    mileage: 22000,
    bodyType: BodyType.SUV,
    fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL,
    drive: DriveType.AWD,
    color: 'Зелёный',
  },
  {
    brandSlug: 'haval',
    modelSlug: 'jolion',
    cityName: 'Ставрополь',
    title: 'Haval Jolion 2023, 1.5 DCT',
    price: 1990000,
    year: 2023,
    mileage: 18000,
    bodyType: BodyType.CROSSOVER,
    fuelType: FuelType.PETROL,
    transmission: Transmission.ROBOT,
    drive: DriveType.FWD,
    color: 'Красный',
  },
];

function shortId(idx: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let n = idx + 1000;
  let out = '';
  for (let i = 0; i < 8; i++) {
    out = chars[n % chars.length]! + out;
    n = Math.floor(n / chars.length) + 1;
  }
  return out;
}

async function main(): Promise<void> {
  console.log('[seed] start');

  await prisma.moderationConfig.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      premoderationEnabled: true,
      newUserPremoderationCount: 3,
      autoApproveScoreBelow: 0.2,
      autoRejectScoreAbove: 0.9,
      perCategory: {},
      stopWords: [],
      blacklistedPhones: [],
      blacklistedEmails: [],
      blacklistedIps: [],
    },
  });

  // [phase-2.5 #1] AdminConfig — runtime key-value стор. Дефолты берутся из
  // ENV (или из ENV.example), модераторы переключают через /admin/config UI.
  const adminConfigDefaults: Array<{ key: string; value: unknown; description: string }> = [
    {
      key: 'moderation.listingsRequireApproval',
      value: true,
      description: 'Новое объявление сначала попадает в очередь модерации.',
    },
    {
      key: 'moderation.reviewsRequireApproval',
      value: process.env.REVIEWS_REQUIRE_APPROVAL !== '0',
      description: 'Новый отзыв сначала попадает в /mod/reviews.',
    },
    {
      key: 'fraud.scoreThreshold',
      value: Number(process.env.FRAUD_SCORE_THRESHOLD ?? 60),
      description: 'Порог fraud-score (0..100), выше которого объявление уходит в NEEDS_HUMAN.',
    },
    {
      key: 'fraud.phashDuplicateThreshold',
      value: Number(process.env.PHASH_DUPLICATE_THRESHOLD ?? 8),
      description: 'Hamming-порог pHash для FraudReport(PHOTO_DUPLICATE).',
    },
    {
      key: 'fraud.textSimhashThreshold',
      value: Number(process.env.FRAUD_TEXT_SIMHASH_THRESHOLD ?? 8),
      description: 'Hamming-порог SimHash описания для FraudReport(TEXT_DUPLICATE).',
    },
    {
      key: 'fraud.newUserHours',
      value: Number(process.env.FRAUD_NEW_USER_HOURS ?? 24),
      description: 'Окно «новый пользователь» для сигнала NEW_USER_UNDER_24H.',
    },
  ];
  for (const cfg of adminConfigDefaults) {
    await prisma.adminConfig.upsert({
      where: { key: cfg.key },
      update: { description: cfg.description },
      create: { key: cfg.key, value: cfg.value as never, description: cfg.description },
    });
  }

  const carsUsed = await prisma.category.upsert({
    where: { slug: 'cars-used' },
    update: {},
    create: {
      slug: 'cars-used',
      name: 'Автомобили с пробегом',
      attributesSchema: { type: 'object', properties: {} },
      isActive: true,
      sortOrder: 10,
    },
  });

  // [W1] Две корневые категории для формы создания: «новые» и «с пробегом».
  // Сортировка — новые первыми (sortOrder=0), затем с пробегом (sortOrder=10).
  await prisma.category.upsert({
    where: { slug: 'cars-new' },
    update: {},
    create: {
      slug: 'cars-new',
      name: 'Новые автомобили',
      attributesSchema: { type: 'object', properties: {} },
      isActive: true,
      sortOrder: 0,
    },
  });

  const summary = await importCatalog(prisma);
  console.log('[seed] catalog import:', summary);

  const partsSummary = await seedPartsCategories(prisma);
  console.log('[seed] parts categories:', partsSummary);

  const usersDef = [
    { email: 'admin@avto05.ru', name: 'Admin', role: UserRole.ADMIN },
    { email: 'moderator@avto05.ru', name: 'Moderator', role: UserRole.MODERATOR },
    { email: 'user@avto05.ru', name: 'Demo User', role: UserRole.USER },
  ];

  const userRecords: { email: string; id: string }[] = [];
  for (const u of usersDef) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { role: u.role, name: u.name, status: UserStatus.ACTIVE },
      create: {
        email: u.email,
        name: u.name,
        role: u.role,
        status: UserStatus.ACTIVE,
        passwordHash: PASSWORD_HASH_PLACEHOLDER,
        emailVerifiedAt: new Date(),
      },
    });
    userRecords.push({ email: u.email, id: user.id });
  }

  const demoUser = userRecords.find((u) => u.email === 'user@avto05.ru')!;

  for (let i = 0; i < DEMO_LISTINGS.length; i++) {
    const d = DEMO_LISTINGS[i]!;
    const brand = await prisma.brand.findUnique({ where: { slug: d.brandSlug } });
    if (!brand) continue;
    const model = await prisma.model.findUnique({
      where: { brandId_slug: { brandId: brand.id, slug: d.modelSlug } },
    });
    if (!model) continue;
    const city = await prisma.city.findFirst({
      where: { name: d.cityName },
      include: { region: true },
    });
    if (!city) continue;

    const listingShortId = shortId(i);
    const existing = await prisma.listing.findUnique({ where: { shortId: listingShortId } });
    if (existing) continue;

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
        status: ListingStatus.PUBLISHED,
        publishedAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      },
    });
  }

  console.log('[seed] done');
}

main()
  .catch((err: unknown) => {
    console.error('[seed] failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
