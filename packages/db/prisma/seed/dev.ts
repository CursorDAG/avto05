import {
  BodyType,
  DealerStatus,
  DealerType,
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
  // [seed-photos] Локальная иллюстрация из apps/web/public/seed.
  image: string;
  price: number;
  year: number;
  mileage: number;
  bodyType: BodyType;
  fuelType: FuelType;
  transmission: Transmission;
  drive: DriveType;
  color: string;
  generationName?: string;
  engineVolume?: number;
  enginePower?: number;
  // Демо-объявление, которое после seed ждёт модератора (статус SUBMITTED).
  // Премодерация в AdminConfig включена, и очередь модератора не должна
  // быть пустой сразу после установки.
  pending?: boolean;
  // [seed-fraud] Предзаполненный fraud-score, чтобы показать разные уровни риска.
  fraudScore?: number;
  // Сигналы антифрода, из которых собран fraudScore (сумма weight = fraudScore).
  fraudSignals?: Array<{ code: string; weight: number }>;
}

const DEMO_LISTINGS: DemoListing[] = [
  {
    brandSlug: 'toyota',
    modelSlug: 'camry',
    cityName: 'Махачкала',
    title: 'Toyota Camry 2018, 2.5 AT',
    image: 'toyota-camry.jpg',
    generationName: 'XV70',
    engineVolume: 2.5,
    enginePower: 181,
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
    image: 'lada-vesta.jpg',
    generationName: 'Mk1',
    engineVolume: 1.6,
    enginePower: 106,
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
    image: 'kia-rio.jpg',
    generationName: 'Mk4',
    engineVolume: 1.6,
    enginePower: 123,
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
    image: 'hyundai-creta.jpg',
    generationName: 'Mk1',
    engineVolume: 2.0,
    enginePower: 149,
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
    image: 'bmw-x5.jpg',
    generationName: 'F15',
    engineVolume: 3.0,
    enginePower: 249,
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
    image: 'mercedes-e-class.jpg',
    generationName: 'W213',
    engineVolume: 2.0,
    enginePower: 197,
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
    image: 'lada-niva.jpg',
    generationName: '2121 (Legend)',
    engineVolume: 1.7,
    enginePower: 83,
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
    image: 'haval-jolion.jpg',
    generationName: 'Mk1',
    engineVolume: 1.5,
    enginePower: 143,
    price: 1990000,
    year: 2023,
    mileage: 18000,
    bodyType: BodyType.CROSSOVER,
    fuelType: FuelType.PETROL,
    transmission: Transmission.ROBOT,
    drive: DriveType.FWD,
    color: 'Красный',
  },
  // Два последних объявления ждут модератора: см. pending ниже по коду.
  {
    brandSlug: 'lada',
    modelSlug: 'granta',
    cityName: 'Махачкала',
    title: 'LADA Granta 2023, 1.6 MT',
    image: 'lada-vesta.jpg',
    generationName: 'Mk1 FL',
    engineVolume: 1.6,
    enginePower: 106,
    price: 720000,
    year: 2023,
    mileage: 12000,
    bodyType: BodyType.SEDAN,
    fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL,
    drive: DriveType.FWD,
    color: 'Серый',
    pending: true,
    fraudScore: 70,
    fraudSignals: [
      { code: 'DUPLICATE_PHOTO', weight: 35 },
      { code: 'DUPLICATE_TEXT', weight: 25 },
      { code: 'CONTACT_SHARED_HISTORY', weight: 10 },
    ],
  },
  {
    brandSlug: 'kia',
    modelSlug: 'sportage',
    cityName: 'Хасавюрт',
    title: 'Kia Sportage 2020, 2.0 AT',
    image: 'kia-rio.jpg',
    generationName: 'QL',
    engineVolume: 2.0,
    enginePower: 150,
    price: 2300000,
    year: 2020,
    mileage: 68000,
    bodyType: BodyType.CROSSOVER,
    fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC,
    drive: DriveType.AWD,
    color: 'Синий',
    pending: true,
    fraudScore: 10,
    fraudSignals: [{ code: 'CONTACT_SHARED_HISTORY', weight: 10 }],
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
    {
      key: 'moderation.autoHideReportsThreshold',
      value: 5,
      description:
        'Скрыть объявление автоматически после N жалоб от разных аккаунтов (0 — выключено).',
    },
    {
      key: 'moderation.autoHideWindowHours',
      value: 24,
      description: 'Окно в часах, за которое считаются жалобы для автоскрытия.',
    },
    {
      key: 'moderation.autoHideMinAccountAgeHours',
      value: 24,
      description:
        'Минимальный возраст аккаунта жалующегося для автоскрытия (анти-абьюз новыми аккаунтами).',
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

  // [contract-change 2026-10-29] Новая корневая категория «Автосервисы»:
  // ремонт, ТО, шиномонтаж, эвакуация. Отдельно от «Запчастей» и «Разборок».
  await prisma.category.upsert({
    where: { slug: 'services' },
    update: {},
    create: {
      slug: 'services',
      name: 'Автосервисы',
      attributesSchema: { type: 'object', properties: {} },
      isActive: true,
      sortOrder: 30,
    },
  });

  // Тарифы платных размещений для локальной разработки и e2e.
  // Цены — dev-заглушки, на проде задаются через админку тарифов.
  await prisma.tariff.upsert({
    where: { code: 'TOP_7D' },
    update: {},
    create: {
      code: 'TOP_7D',
      name: 'ТОП на 7 дней',
      priceRub: 490,
      durationDays: 7,
      features: { kind: 'TOP', promotionDays: 7 },
      isActive: true,
    },
  });
  await prisma.tariff.upsert({
    where: { code: 'URGENT_3D' },
    update: {},
    create: {
      code: 'URGENT_3D',
      name: 'Срочно на 3 дня',
      priceRub: 290,
      durationDays: 3,
      features: { kind: 'URGENT', promotionDays: 3 },
      isActive: true,
    },
  });

  const summary = await importCatalog(prisma);
  console.log('[seed] catalog import:', summary);

  const partsSummary = await seedPartsCategories(prisma);
  console.log('[seed] parts categories:', partsSummary);

  const usersDef = [
    // SUPERADMIN — единственная роль, которой доступна смена ролей (MFA пока нет).
    { email: 'superadmin@avto05.ru', name: 'Superadmin', role: UserRole.SUPERADMIN },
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

  // [seed-dealers] Демо-разборка: страница /dismantlers не должна пустовать,
  // а e2e проверяет карточку, бейдж типа и фильтр по региону на реальных данных.
  // Регион/город — строки на User (так их читает DealersService при фильтре).
  const dealerUser = await prisma.user.upsert({
    where: { email: 'dealer@avto05.ru' },
    update: {
      name: 'Магомед Алиев',
      status: UserStatus.ACTIVE,
      region: 'Республика Дагестан',
      city: 'Махачкала',
    },
    create: {
      email: 'dealer@avto05.ru',
      name: 'Магомед Алиев',
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      passwordHash: PASSWORD_HASH_PLACEHOLDER,
      emailVerifiedAt: new Date(),
      region: 'Республика Дагестан',
      city: 'Махачкала',
    },
  });
  await prisma.dealerProfile.upsert({
    where: { ownerUserId: dealerUser.id },
    update: {
      companyName: 'Авторазборка «Кавказ»',
      type: DealerType.DISMANTLING,
      status: DealerStatus.ACTIVE,
    },
    create: {
      ownerUserId: dealerUser.id,
      companyName: 'Авторазборка «Кавказ»',
      type: DealerType.DISMANTLING,
      status: DealerStatus.ACTIVE,
      inn: '0500000000',
      legalAddress: 'Махачкала, ул. Демо, 1',
      contactPhone: '+79280000001',
      contactEmail: 'dealer@avto05.ru',
      description: 'Демо-профиль авторазборки для локальной разработки и e2e.',
    },
  });

  // [seed-reviews] Демо-отзывы для раздела «Отзывы» админки: один ждёт
  // модерации, один уже одобрен. conversationId — null (уникальность в БД:
  // authorId+conversationId; для null Postgres допускает дубликаты).
  const reviewAuthor = userRecords.find((u) => u.email === 'moderator@avto05.ru')!;
  const existingReviews = await prisma.review.count();
  if (existingReviews === 0) {
    await prisma.review.createMany({
      data: [
        {
          authorId: reviewAuthor.id,
          targetUserId: demoUser.id,
          rating: 5,
          text: 'Машина как на фото, продавец отвечал быстро. Рекомендую.',
          type: 'BUYER_TO_SELLER',
          status: 'PENDING',
        },
        {
          authorId: reviewAuthor.id,
          targetUserId: demoUser.id,
          rating: 4,
          text: 'Всё прошло нормально, небольшая задержка с показом.',
          type: 'BUYER_TO_SELLER',
          status: 'APPROVED',
        },
      ],
    });
  }

  for (let i = 0; i < DEMO_LISTINGS.length; i++) {
    const d = DEMO_LISTINGS[i]!;
    const brand = await prisma.brand.findUnique({ where: { slug: d.brandSlug } });
    if (!brand) continue;
    const model = await prisma.model.findUnique({
      where: { brandId_slug: { brandId: brand.id, slug: d.modelSlug } },
    });
    if (!model) continue;
    const generation = d.generationName
      ? await prisma.generation.findFirst({
          where: { modelId: model.id, name: d.generationName },
          select: { id: true },
        })
      : null;
    const city = await prisma.city.findFirst({
      where: { name: d.cityName },
      include: { region: true },
    });
    if (!city) continue;

    const listingShortId = shortId(i);
    const existing = await prisma.listing.findUnique({ where: { shortId: listingShortId } });

    // [seed-photos] Идемпотентно: объявление могло быть создано до появления
    // фото в сиде — тогда досоздаём только фото, не трогая данные объявления.
    const listing =
      existing ??
      (await prisma.listing.create({
        data: {
          shortId: listingShortId,
          authorId: demoUser.id,
          categoryId: carsUsed.id,
          brandId: brand.id,
          brandName: brand.name,
          modelId: model.id,
          modelName: model.name,
          generationId: generation?.id ?? null,
          engineVolume: d.engineVolume ?? null,
          enginePower: d.enginePower ?? null,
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
          // pending-объявления не публикуются: они должны попасть в очередь
          // /admin/moderation, иначе модератору после seed нечего проверять.
          status: d.pending ? ListingStatus.SUBMITTED : ListingStatus.PUBLISHED,
          publishedAt: d.pending ? null : new Date(),
          expiresAt: d.pending ? null : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
          fraudScore: d.pending ? (d.fraudScore ?? null) : null,
        },
      }));

    // Сигналы скоринга: без него в очереди модерации не видно, ИЗ ЧЕГО
    // сложился риск. В реальном флоу их пишет worker antifraud-scoring.
    if (d.pending && d.fraudSignals) {
      await prisma.listingScore.upsert({
        where: { listingId: listing.id },
        create: {
          listingId: listing.id,
          score: d.fraudScore ?? 0,
          signals: d.fraudSignals as unknown as never,
        },
        update: {
          score: d.fraudScore ?? 0,
          signals: d.fraudSignals as unknown as never,
        },
      });
    }

    const photoCount = await prisma.listingPhoto.count({ where: { listingId: listing.id } });
    if (photoCount === 0) {
      await prisma.listingPhoto.create({
        data: {
          listingId: listing.id,
          url: `/seed/${d.image}`,
          // Миниатюра 640×480 WebP (~4 КБ) вместо исходника 2400×1800: карточки
          // в лентах грузят именно её (см. thumbUrl в HomeListingCard).
          thumbUrl: `/seed/thumbs/${d.image.replace(/\.jpg$/, '.webp')}`,
          width: 1200,
          height: 900,
          sortOrder: 0,
          pHash: `seed-${listingShortId}`,
        },
      });
    }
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
