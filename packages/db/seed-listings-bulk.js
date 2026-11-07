// Bulk seed для создания 200-300 тестовых объявлений
// Запуск: DATABASE_URL="postgresql://avto05:avto05dev@localhost:5432/avto05" node packages/db/seed-listings-bulk.js

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Тестовый пароль: password123
const PASSWORD_HASH = '$argon2id$v=19$m=19456,t=2,p=1$4AIyh97ZIc0asmFlW+VafA$sD1vmP9kLyFM8G1wFm9dHY5RovLAZSd6u3aVH1oHu/8';

// Генератор уникального shortId
function generateShortId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

// Генератор случайного номера телефона
function generatePhone() {
  const codes = ['928', '988', '989', '963', '906', '967', '999'];
  const code = codes[Math.floor(Math.random() * codes.length)];
  const num = Math.floor(1000000 + Math.random() * 9000000);
  return `+7${code}${num}`;
}

// Описания автомобилей
const descriptions = [
  'В отличном состоянии. Один владелец. Полное ТО у дилера.',
  'Ухоженный автомобиль. Не бита, не крашена. Все документы.',
  'Продаю в связи с переездом. Торг уместен.',
  'Машина на ходу, все работает. Свежее ТО.',
  'Хорошее состояние. Вложений не требует.',
  'Куплена в салоне, обслуживалась у официального дилера.',
  'Реальный пробег. Можно проверить в любом сервисе.',
  'Цена договорная при осмотре. Звоните.',
  'Продаю срочно. Возможен обмен.',
  'Все вопросы по телефону. Торг при осмотре.',
];

// Цвета
const colors = [
  'Чёрный', 'Белый', 'Серебристый', 'Серый', 'Синий',
  'Красный', 'Зелёный', 'Коричневый', 'Бежевый', 'Золотой'
];

// Статусы распределения
const STATUS_DISTRIBUTION = {
  PUBLISHED: 0.7,    // 70%
  SOLD: 0.2,         // 20%
  EXPIRED: 0.1,      // 10%
};

function pickStatus() {
  const r = Math.random();
  if (r < STATUS_DISTRIBUTION.PUBLISHED) return 'PUBLISHED';
  if (r < STATUS_DISTRIBUTION.PUBLISHED + STATUS_DISTRIBUTION.SOLD) return 'SOLD';
  return 'EXPIRED';
}

// Функция создания демо-пользователей
async function createDemoUsers(count = 20) {
  console.log(`Создание ${count} demo пользователей...`);

  const existingUsers = await prisma.user.findMany({
    where: { email: { startsWith: 'demo' } },
    select: { id: true }
  });

  if (existingUsers.length >= count) {
    console.log(`  ✓ Уже есть ${existingUsers.length} demo пользователей`);
    return existingUsers.map(u => u.id);
  }

  const usersToCreate = count - existingUsers.length;
  const newUsers = [];

  for (let i = existingUsers.length; i < count; i++) {
    const user = await prisma.user.create({
      data: {
        email: `demo${i + 1}@avto05.ru`,
        passwordHash: PASSWORD_HASH,
        name: `Демо Пользователь ${i + 1}`,
        status: 'ACTIVE',
        role: 'USER',
      },
    });
    newUsers.push(user.id);
  }

  console.log(`  ✓ Создано ${usersToCreate} новых пользователей`);
  return [...existingUsers.map(u => u.id), ...newUsers];
}

// Получение данных из БД
async function fetchCatalogData() {
  console.log('Загрузка данных каталога...');

  const [brands, regions, categories] = await Promise.all([
    prisma.brand.findMany({
      include: {
        models: {
          select: { id: true, slug: true, name: true }
        }
      }
    }),
    prisma.region.findMany({
      include: {
        cities: {
          select: { id: true, name: true, lat: true, lng: true }
        }
      }
    }),
    prisma.category.findMany({
      where: { parentId: null },
      select: { id: true, slug: true, name: true }
    })
  ]);

  // Фильтруем бренды с моделями
  const brandsWithModels = brands.filter(b => b.models.length > 0);

  // Получаем регионы Дагестана и СКФО
  const dagestaRegion = regions.find(r => r.iso === 'RU-DA');
  const skfoRegions = regions.filter(r =>
    ['RU-DA', 'RU-CE', 'RU-KB', 'RU-SE', 'RU-IN', 'RU-KC', 'RU-STA'].includes(r.iso)
  );

  console.log(`  ✓ Бренды: ${brandsWithModels.length}`);
  console.log(`  ✓ Регионы СКФО: ${skfoRegions.length}`);
  console.log(`  ✓ Категории: ${categories.length}`);

  return {
    brands: brandsWithModels,
    dagestaRegion,
    skfoRegions,
    categories,
  };
}

// Создание одного объявления
async function createListing(data, users, catalogData) {
  const { brands, dagestaRegion, skfoRegions, categories } = catalogData;

  // 60% — Дагестан, 40% — остальные СКФО
  const isDagestan = Math.random() < 0.6;
  const region = isDagestan && dagestaRegion
    ? dagestaRegion
    : skfoRegions[Math.floor(Math.random() * skfoRegions.length)];

  if (!region || region.cities.length === 0) {
    throw new Error('Регион без городов');
  }

  const city = region.cities[Math.floor(Math.random() * region.cities.length)];
  const brand = brands[Math.floor(Math.random() * brands.length)];
  const model = brand.models[Math.floor(Math.random() * brand.models.length)];
  const category = categories[Math.floor(Math.random() * categories.length)];
  const userId = users[Math.floor(Math.random() * users.length)];

  const year = 2010 + Math.floor(Math.random() * 15); // 2010-2024
  const mileage = 10000 + Math.floor(Math.random() * 290000); // 10k-300k км
  const price = 300000 + Math.floor(Math.random() * 4700000); // 300k-5M руб

  const bodyTypes = ['SEDAN', 'HATCHBACK', 'WAGON', 'SUV', 'CROSSOVER', 'COUPE'];
  const fuelTypes = ['PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC'];
  const transmissions = ['MANUAL', 'AUTOMATIC', 'ROBOT', 'CVT'];
  const driveTypes = ['FWD', 'RWD', 'AWD'];

  const bodyType = bodyTypes[Math.floor(Math.random() * bodyTypes.length)];
  const fuelType = fuelTypes[Math.floor(Math.random() * fuelTypes.length)];
  const transmission = transmissions[Math.floor(Math.random() * transmissions.length)];
  const drive = driveTypes[Math.floor(Math.random() * driveTypes.length)];
  const color = colors[Math.floor(Math.random() * colors.length)];

  const engineVolume = (1.0 + Math.random() * 4.0).toFixed(1); // 1.0-5.0л
  const enginePower = 80 + Math.floor(Math.random() * 320); // 80-400 л.с.

  const transmissionLabel = {
    MANUAL: 'MT',
    AUTOMATIC: 'AT',
    ROBOT: 'AMT',
    CVT: 'CVT'
  }[transmission];

  const title = `${brand.name} ${model.name} ${year}, ${engineVolume} ${transmissionLabel}`;
  const description = descriptions[Math.floor(Math.random() * descriptions.length)];

  const status = pickStatus();
  const publishedAt = status === 'PUBLISHED' || status === 'SOLD' || status === 'EXPIRED'
    ? new Date(Date.now() - Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000)) // До 30 дней назад
    : null;

  const expiresAt = status === 'EXPIRED'
    ? new Date(Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000)) // Истекло в последние 7 дней
    : (status === 'PUBLISHED' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null); // +30 дней для активных

  return prisma.listing.create({
    data: {
      shortId: generateShortId(),
      authorId: userId,
      categoryId: category.id,
      brandId: brand.id,
      brandName: brand.name,
      modelId: model.id,
      modelName: model.name,
      title,
      description,
      price,
      currency: 'RUB',
      isNegotiable: Math.random() > 0.5,
      isExchange: Math.random() > 0.8,
      year,
      mileage,
      bodyType,
      fuelType,
      transmission,
      drive,
      enginePower,
      engineVolume: parseFloat(engineVolume),
      color,
      ownersCount: 1 + Math.floor(Math.random() * 3),
      hasPts: true,
      ptsType: ['ORIGINAL', 'DUPLICATE', 'ELECTRONIC'][Math.floor(Math.random() * 3)],
      customsCleared: true,
      condition: 'USED',
      regionId: region.id,
      regionName: region.name,
      cityId: city.id,
      cityName: city.name,
      lat: city.lat,
      lng: city.lng,
      attributes: {},
      status,
      publishedAt,
      expiresAt,
      viewsCount: status === 'PUBLISHED' ? Math.floor(Math.random() * 500) : 0,
      favoritesCount: status === 'PUBLISHED' ? Math.floor(Math.random() * 20) : 0,
      contactsCount: status === 'PUBLISHED' || status === 'SOLD' ? Math.floor(Math.random() * 30) : 0,
    },
  });
}

// Главная функция
async function main() {
  console.log('=== Bulk Seed для объявлений Avto05.ru ===\n');

  try {
    // 1. Создаём демо-пользователей
    const users = await createDemoUsers(20);

    // 2. Загружаем данные каталога
    const catalogData = await fetchCatalogData();

    if (catalogData.brands.length === 0) {
      throw new Error('Нет брендов с моделями в БД. Запустите seed:dev сначала.');
    }

    if (catalogData.skfoRegions.length === 0) {
      throw new Error('Нет регионов СКФО в БД. Запустите seed:dev сначала.');
    }

    // 3. Проверяем существующие объявления
    const existingCount = await prisma.listing.count();
    console.log(`\nТекущее количество объявлений: ${existingCount}`);

    // 4. Создаём объявления
    const targetCount = 250;
    const toCreate = Math.max(0, targetCount - existingCount);

    if (toCreate === 0) {
      console.log(`\n✓ Уже достаточно объявлений (цель: ${targetCount})`);
      return;
    }

    console.log(`\nСоздание ${toCreate} объявлений...`);

    const created = {
      total: 0,
      PUBLISHED: 0,
      SOLD: 0,
      EXPIRED: 0,
      dagestan: 0,
      skfo: 0,
    };

    for (let i = 0; i < toCreate; i++) {
      try {
        const listing = await createListing(null, users, catalogData);

        created.total++;
        created[listing.status]++;

        if (listing.regionName.includes('Дагестан') || listing.regionName === 'Республика Дагестан') {
          created.dagestan++;
        } else {
          created.skfo++;
        }

        if ((i + 1) % 50 === 0) {
          console.log(`  Создано ${i + 1}/${toCreate}...`);
        }
      } catch (err) {
        console.error(`  Ошибка при создании объявления ${i + 1}:`, err.message);
      }
    }

    console.log('\n=== Статистика ===');
    console.log(`Всего создано: ${created.total}`);
    console.log(`\nПо статусам:`);
    console.log(`  PUBLISHED: ${created.PUBLISHED} (${((created.PUBLISHED / created.total) * 100).toFixed(1)}%)`);
    console.log(`  SOLD: ${created.SOLD} (${((created.SOLD / created.total) * 100).toFixed(1)}%)`);
    console.log(`  EXPIRED: ${created.EXPIRED} (${((created.EXPIRED / created.total) * 100).toFixed(1)}%)`);
    console.log(`\nПо регионам:`);
    console.log(`  Дагестан: ${created.dagestan} (${((created.dagestan / created.total) * 100).toFixed(1)}%)`);
    console.log(`  Остальные СКФО: ${created.skfo} (${((created.skfo / created.total) * 100).toFixed(1)}%)`);

    const finalCount = await prisma.listing.count();
    console.log(`\nИтого объявлений в БД: ${finalCount}`);

  } catch (error) {
    console.error('\n❌ Ошибка:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
