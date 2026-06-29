import {
  BodyType,
  Condition,
  DriveType,
  FuelType,
  ListingStatus,
  PrismaClient,
  PtsType,
  Transmission,
} from '@prisma/client';

const prisma = new PrismaClient();

const AUTHOR_EMAIL = 'qa@avto05.local';

// [W7] VIN-алфавит без I, O, Q (стандарт ISO 3779).
const VIN_ALPHABET = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
function randomVin(seed: number): string {
  let n = (seed * 2654435761) >>> 0;
  let s = '';
  for (let i = 0; i < 17; i++) {
    n = (n * 1103515245 + 12345) >>> 0;
    s += VIN_ALPHABET[n % VIN_ALPHABET.length]!;
  }
  return s;
}

// [W7] Госномер РФ: «X000XX 05». Допустимые буквы — А, В, Е, К, М, Н, О, Р, С,
// Т, У, Х (внешне совпадают с латиницей). Регион 05 — Дагестан.
const PLATE_LETTERS = 'АВЕКМНОРСТУХ';
function randomPlate(seed: number): string {
  let n = (seed * 31337) >>> 0;
  const pick = (mod: number): number => {
    n = (n * 22695477 + 1) >>> 0;
    return n % mod;
  };
  const l1 = PLATE_LETTERS[pick(PLATE_LETTERS.length)]!;
  const d1 = pick(10);
  const d2 = pick(10);
  const d3 = pick(10);
  const l2 = PLATE_LETTERS[pick(PLATE_LETTERS.length)]!;
  const l3 = PLATE_LETTERS[pick(PLATE_LETTERS.length)]!;
  return `${l1}${d1}${d2}${d3}${l2}${l3} 05`;
}

// 80% ORIGINAL, 15% DUPLICATE, 5% ELECTRONIC.
function pickPtsType(seed: number): PtsType {
  const r = ((seed * 9999991) >>> 0) % 100;
  if (r < 80) return PtsType.ORIGINAL;
  if (r < 95) return PtsType.DUPLICATE;
  return PtsType.ELECTRONIC;
}

interface Demo {
  brandSlug: string;
  modelSlug: string;
  cityName: string;
  category: 'cars-new' | 'cars-used';
  title: string;
  description: string;
  price: number;
  year: number;
  mileage: number;
  bodyType: BodyType;
  fuelType: FuelType;
  transmission: Transmission;
  drive: DriveType;
  color: string;
  condition: Condition;
  enginePower?: number;
  engineVolume?: number;
  ownersCount?: number;
  isNegotiable?: boolean;
}

const D: Demo[] = [
  {
    brandSlug: 'lada', modelSlug: '2114', cityName: 'Махачкала', category: 'cars-used',
    title: 'LADA 2114 2012, 1.6 MT', description: 'ВАЗ-2114, родной пробег, не битая, не крашена. Один хозяин. Музыка, литые диски R15. Все ТО вовремя.',
    price: 220000, year: 2012, mileage: 145000, bodyType: BodyType.HATCHBACK, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.FWD, color: 'Серебристый', condition: Condition.USED,
    enginePower: 89, engineVolume: 1.6, ownersCount: 1, isNegotiable: true,
  },
  {
    brandSlug: 'lada', modelSlug: 'granta', cityName: 'Каспийск', category: 'cars-used',
    title: 'LADA Granta 2018, 1.6 AT', description: 'Гранта-лифтбек, автомат, кондиционер, ЭСП. Машина в идеальном состоянии, гаражное хранение.',
    price: 580000, year: 2018, mileage: 67000, bodyType: BodyType.LIFTBACK, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.FWD, color: 'Белый', condition: Condition.USED,
    enginePower: 98, engineVolume: 1.6, ownersCount: 1,
  },
  {
    brandSlug: 'lada', modelSlug: 'vesta', cityName: 'Хасавюрт', category: 'cars-used',
    title: 'LADA Vesta 2020, 1.8 MT', description: 'Веста седан, комплектация Luxe, мультимедиа, камера заднего вида, климат-контроль.',
    price: 870000, year: 2020, mileage: 48000, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.FWD, color: 'Сине-чёрный', condition: Condition.USED,
    enginePower: 122, engineVolume: 1.8, ownersCount: 1, isNegotiable: true,
  },
  {
    brandSlug: 'lada', modelSlug: 'niva', cityName: 'Буйнакск', category: 'cars-used',
    title: 'LADA Niva 2015, 1.7 MT', description: 'Нива внедорожник, полный привод, идеально для горных дорог. Резина зима/лето в комплекте.',
    price: 410000, year: 2015, mileage: 89000, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.AWD, color: 'Тёмно-зелёный', condition: Condition.USED,
    enginePower: 83, engineVolume: 1.7, ownersCount: 2,
  },
  {
    brandSlug: 'toyota', modelSlug: 'camry', cityName: 'Махачкала', category: 'cars-used',
    title: 'Toyota Camry 2019, 2.5 AT', description: 'Camry V70, комплектация Престиж Safety. Кожаный салон, панорама, JBL. Всё ТО у официалов.',
    price: 2350000, year: 2019, mileage: 78000, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.FWD, color: 'Чёрный', condition: Condition.USED,
    enginePower: 181, engineVolume: 2.5, ownersCount: 1, isNegotiable: true,
  },
  {
    brandSlug: 'toyota', modelSlug: 'corolla', cityName: 'Дербент', category: 'cars-used',
    title: 'Toyota Corolla 2016, 1.6 CVT', description: 'Королла E180, вариатор, в отличном состоянии. ПТС оригинал, 2 ключа.',
    price: 1280000, year: 2016, mileage: 112000, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.CVT, drive: DriveType.FWD, color: 'Серебристый', condition: Condition.USED,
    enginePower: 122, engineVolume: 1.6, ownersCount: 2,
  },
  {
    brandSlug: 'toyota', modelSlug: 'land-cruiser', cityName: 'Махачкала', category: 'cars-used',
    title: 'Toyota Land Cruiser 200 2017, 4.5d AT', description: 'Крузак 200, дизель, рестайлинг. Полный фарш: вентиляция сидений, мультимедиа Pioneer, 8 ABS, обвес.',
    price: 5800000, year: 2017, mileage: 165000, bodyType: BodyType.SUV, fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.AWD, color: 'Чёрный', condition: Condition.USED,
    enginePower: 249, engineVolume: 4.5, ownersCount: 2, isNegotiable: true,
  },
  {
    brandSlug: 'hyundai', modelSlug: 'solaris', cityName: 'Каспийск', category: 'cars-used',
    title: 'Hyundai Solaris 2020, 1.6 AT', description: 'Солярис седан, рестайлинг, климат, мультируль, обогрев сидений и руля. Один хозяин.',
    price: 1180000, year: 2020, mileage: 52000, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.FWD, color: 'Белый', condition: Condition.USED,
    enginePower: 123, engineVolume: 1.6, ownersCount: 1,
  },
  {
    brandSlug: 'hyundai', modelSlug: 'creta', cityName: 'Махачкала', category: 'cars-used',
    title: 'Hyundai Creta 2019, 2.0 AT 4WD', description: 'Крета 2.0 полный привод, комплектация Travel. Камера, парктроники, подогревы.',
    price: 1520000, year: 2019, mileage: 71000, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.AWD, color: 'Серый', condition: Condition.USED,
    enginePower: 149, engineVolume: 2.0, ownersCount: 1,
  },
  {
    brandSlug: 'kia', modelSlug: 'rio', cityName: 'Избербаш', category: 'cars-used',
    title: 'Kia Rio 2018, 1.6 AT', description: 'Kia Rio X-Line кросс-хэтчбек, комплектация Premium. Мультимедиа с навигацией.',
    price: 980000, year: 2018, mileage: 86000, bodyType: BodyType.HATCHBACK, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.FWD, color: 'Красный', condition: Condition.USED,
    enginePower: 123, engineVolume: 1.6, ownersCount: 2, isNegotiable: true,
  },
  {
    brandSlug: 'kia', modelSlug: 'sportage', cityName: 'Хасавюрт', category: 'cars-used',
    title: 'Kia Sportage 2017, 2.0 AT 4WD', description: 'Спортейдж 4 поколение, полный привод, кожа, панорамная крыша, навигация.',
    price: 1680000, year: 2017, mileage: 124000, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.AWD, color: 'Белый', condition: Condition.USED,
    enginePower: 150, engineVolume: 2.0, ownersCount: 2,
  },
  {
    brandSlug: 'mercedes-benz', modelSlug: 'e-class', cityName: 'Махачкала', category: 'cars-used',
    title: 'Mercedes-Benz E-Class 2018, 2.0d AT', description: 'E220d W213 AMG-пакет, дизель, кожа Designo, ассистенты, мультимедиа Comand.',
    price: 3450000, year: 2018, mileage: 98000, bodyType: BodyType.SEDAN, fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.RWD, color: 'Чёрный', condition: Condition.USED,
    enginePower: 194, engineVolume: 2.0, ownersCount: 1,
  },
  {
    brandSlug: 'mercedes-benz', modelSlug: 'gle', cityName: 'Дербент', category: 'cars-used',
    title: 'Mercedes-Benz GLE 350 2019, 3.0d AT', description: 'GLE 350d 4MATIC, кожа Nappa, AMG-обвес, пневмоподвеска, Burmester. Состояние нового.',
    price: 5200000, year: 2019, mileage: 85000, bodyType: BodyType.SUV, fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.AWD, color: 'Чёрный', condition: Condition.USED,
    enginePower: 272, engineVolume: 3.0, ownersCount: 1, isNegotiable: true,
  },
  {
    brandSlug: 'bmw', modelSlug: 'x5', cityName: 'Махачкала', category: 'cars-used',
    title: 'BMW X5 2017, 3.0d AT', description: 'BMW X5 F15 xDrive30d, M-пакет, панорама, Harman/Kardon, проекция, ассистенты.',
    price: 3850000, year: 2017, mileage: 132000, bodyType: BodyType.SUV, fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.AWD, color: 'Тёмно-синий', condition: Condition.USED,
    enginePower: 249, engineVolume: 3.0, ownersCount: 2,
  },
  {
    brandSlug: 'bmw', modelSlug: '5-series', cityName: 'Каспийск', category: 'cars-used',
    title: 'BMW 5 серии 2019, 2.0 AT', description: 'BMW 520d G30, дизель, M Sport, кожа, проекция, лазерные фары.',
    price: 3100000, year: 2019, mileage: 76000, bodyType: BodyType.SEDAN, fuelType: FuelType.DIESEL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.RWD, color: 'Серый', condition: Condition.USED,
    enginePower: 190, engineVolume: 2.0, ownersCount: 1,
  },
  {
    brandSlug: 'volkswagen', modelSlug: 'polo', cityName: 'Кизляр', category: 'cars-used',
    title: 'Volkswagen Polo 2019, 1.6 AT', description: 'Polo седан, комплектация Comfortline, климат, мультимедиа, парктроники.',
    price: 1050000, year: 2019, mileage: 64000, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.FWD, color: 'Серебристый', condition: Condition.USED,
    enginePower: 110, engineVolume: 1.6, ownersCount: 1,
  },
  {
    brandSlug: 'volkswagen', modelSlug: 'tiguan', cityName: 'Махачкала', category: 'cars-used',
    title: 'Volkswagen Tiguan 2018, 2.0 AT 4MOTION', description: 'Тигуан 2 поколение, полный привод, R-Line, панорама, кожа.',
    price: 2150000, year: 2018, mileage: 92000, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.AWD, color: 'Белый', condition: Condition.USED,
    enginePower: 180, engineVolume: 2.0, ownersCount: 1, isNegotiable: true,
  },
  {
    brandSlug: 'renault', modelSlug: 'logan', cityName: 'Буйнакск', category: 'cars-used',
    title: 'Renault Logan 2017, 1.6 MT', description: 'Логан 2 поколение, экономичный, в хорошем состоянии. Подходит как первая машина.',
    price: 470000, year: 2017, mileage: 138000, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.FWD, color: 'Серый', condition: Condition.USED,
    enginePower: 102, engineVolume: 1.6, ownersCount: 2, isNegotiable: true,
  },
  {
    brandSlug: 'renault', modelSlug: 'duster', cityName: 'Хасавюрт', category: 'cars-used',
    title: 'Renault Duster 2020, 2.0 MT 4WD', description: 'Дастер 2.0 полный привод, комплектация Privilege. Идеален для Дагестана.',
    price: 1240000, year: 2020, mileage: 54000, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.AWD, color: 'Бежевый', condition: Condition.USED,
    enginePower: 143, engineVolume: 2.0, ownersCount: 1,
  },
  {
    brandSlug: 'nissan', modelSlug: 'qashqai', cityName: 'Махачкала', category: 'cars-used',
    title: 'Nissan Qashqai 2018, 2.0 CVT', description: 'Кашкай J11 рестайлинг, вариатор, комплектация SE+. Камера 360, навигация.',
    price: 1620000, year: 2018, mileage: 81000, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.CVT, drive: DriveType.FWD, color: 'Тёмно-серый', condition: Condition.USED,
    enginePower: 144, engineVolume: 2.0, ownersCount: 1,
  },
  {
    brandSlug: 'lada', modelSlug: 'granta', cityName: 'Каспийск', category: 'cars-new',
    title: 'LADA Granta 2026, 1.6 MT — новая', description: 'Новая Гранта седан Standard 2026 модельного года. ПТС электронный, гарантия 3 года/100 000 км.',
    price: 745000, year: 2026, mileage: 0, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.FWD, color: 'Белый', condition: Condition.NEW,
    enginePower: 90, engineVolume: 1.6, ownersCount: 0,
  },
  {
    brandSlug: 'lada', modelSlug: 'vesta', cityName: 'Махачкала', category: 'cars-new',
    title: 'LADA Vesta 2026, 1.6 MT — новая', description: 'Новая Веста SW Cross 2026, комплектация Luxe Prestige. Полная гарантия завода.',
    price: 1395000, year: 2026, mileage: 0, bodyType: BodyType.WAGON, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.FWD, color: 'Сине-чёрный', condition: Condition.NEW,
    enginePower: 122, engineVolume: 1.6, ownersCount: 0,
  },
  {
    brandSlug: 'lada', modelSlug: 'niva', cityName: 'Махачкала', category: 'cars-new',
    title: 'LADA Niva Travel 2026, 1.7 MT — новая', description: 'Новая Niva Travel 2026, комплектация Luxe. Полный привод, кондиционер.',
    price: 1180000, year: 2026, mileage: 0, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.AWD, color: 'Серебристый', condition: Condition.NEW,
    enginePower: 83, engineVolume: 1.7, ownersCount: 0,
  },
  {
    brandSlug: 'haval', modelSlug: 'jolion', cityName: 'Дербент', category: 'cars-new',
    title: 'Haval Jolion 2026, 1.5 DCT — новый', description: 'Новый Haval Jolion Premium 2026, робот, комплектация Tech Plus. Гарантия 3 года.',
    price: 2050000, year: 2026, mileage: 0, bodyType: BodyType.SUV, fuelType: FuelType.PETROL,
    transmission: Transmission.AUTOMATIC, drive: DriveType.FWD, color: 'Чёрный', condition: Condition.NEW,
    enginePower: 143, engineVolume: 1.5, ownersCount: 0,
  },
  {
    brandSlug: 'lada', modelSlug: '2107', cityName: 'Хасавюрт', category: 'cars-used',
    title: 'LADA 2107 2010, 1.6 MT', description: 'Классика «семёрка», в рабочем состоянии. Двигатель не дымит, коробка чёткая.',
    price: 95000, year: 2010, mileage: 178000, bodyType: BodyType.SEDAN, fuelType: FuelType.PETROL,
    transmission: Transmission.MANUAL, drive: DriveType.RWD, color: 'Тёмно-синий', condition: Condition.USED,
    enginePower: 73, engineVolume: 1.6, ownersCount: 3, isNegotiable: true,
  },
];

const PHOTOS = [
  'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=1200&q=80',
  'https://images.unsplash.com/photo-1502877338535-766e1452684a?w=1200&q=80',
  'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200&q=80',
  'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200&q=80',
  'https://images.unsplash.com/photo-1542362567-b07e54358753?w=1200&q=80',
  'https://images.unsplash.com/photo-1583121274602-3e2820c69888?w=1200&q=80',
  'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?w=1200&q=80',
  'https://images.unsplash.com/photo-1547036967-23d11aacaee0?w=1200&q=80',
  'https://images.unsplash.com/photo-1494905998402-395d579af36f?w=1200&q=80',
  'https://images.unsplash.com/photo-1605559424843-9e4c228bf1c2?w=1200&q=80',
];

function shortId(seed: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  let n = seed * 9301 + 49297;
  for (let i = 0; i < 6; i++) {
    s += alphabet[n % alphabet.length]!;
    n = Math.floor(n / alphabet.length) + 1234567;
  }
  return 'D' + s.slice(0, 5);
}

async function main() {
  const author = await prisma.user.findUnique({ where: { email: AUTHOR_EMAIL } });
  if (!author) throw new Error(`Author ${AUTHOR_EMAIL} not found`);

  const carsUsed = await prisma.category.findUnique({ where: { slug: 'cars-used' } });
  const carsNew = await prisma.category.findUnique({ where: { slug: 'cars-new' } });
  if (!carsUsed || !carsNew) throw new Error('Categories cars-used / cars-new missing');

  let created = 0, updated = 0, missing = 0;
  for (let i = 0; i < D.length; i++) {
    const d = D[i]!;
    const brand = await prisma.brand.findUnique({ where: { slug: d.brandSlug } });
    if (!brand) { console.warn(`miss brand ${d.brandSlug}`); missing++; continue; }
    const model = await prisma.model.findUnique({
      where: { brandId_slug: { brandId: brand.id, slug: d.modelSlug } },
    });
    if (!model) { console.warn(`miss model ${d.brandSlug}/${d.modelSlug}`); missing++; continue; }
    const city = await prisma.city.findFirst({
      where: { name: d.cityName }, include: { region: true },
    });
    if (!city) { console.warn(`miss city ${d.cityName}`); missing++; continue; }

    const sid = shortId(i + 100);
    const cat = d.category === 'cars-new' ? carsNew : carsUsed;

    // [W7] Документы ТС, генерим детерминированно по индексу.
    const vehicleDocs = {
      vin: randomVin(i + 1),
      govPlate: randomPlate(i + 1),
      hasPts: true,
      ptsType: pickPtsType(i + 1),
      // Если у города в БД есть точные lat/lng — берём их, иначе — центр Махачкалы.
      lat: typeof city.lat === 'number' ? city.lat : 42.984,
      lng: typeof city.lng === 'number' ? city.lng : 47.504,
    };

    const existing = await prisma.listing.findUnique({ where: { shortId: sid } });
    if (existing) {
      // [W7] Идемпотентный update только для добавленных в W7 полей. Прочие
      // поля не трогаем, чтобы не затирать вмешательства модератора и т.п.
      await prisma.listing.update({
        where: { id: existing.id },
        data: {
          vin: existing.vin ?? vehicleDocs.vin,
          govPlate: existing.govPlate ?? vehicleDocs.govPlate,
          hasPts: existing.hasPts ?? vehicleDocs.hasPts,
          ptsType: existing.ptsType ?? vehicleDocs.ptsType,
          lat: existing.lat ?? vehicleDocs.lat,
          lng: existing.lng ?? vehicleDocs.lng,
        },
      });
      updated++;
      continue;
    }

    const photoCount = 3 + (i % 3);
    const photos = Array.from({ length: photoCount }).map((_, p) => {
      const url = PHOTOS[(i + p) % PHOTOS.length]!;
      return {
        url, thumbUrl: url + '&w=400',
        width: 1200, height: 800, sortOrder: p,
        pHash: `demo${i}p${p}`.padEnd(16, '0'),
        exifStripped: true,
      };
    });

    const publishedAt = new Date(Date.now() - (D.length - i) * 3600 * 1000);

    await prisma.listing.create({
      data: {
        shortId: sid,
        authorId: author.id,
        categoryId: cat.id,
        brandId: brand.id, brandName: brand.name,
        modelId: model.id, modelName: model.name,
        title: d.title, description: d.description,
        price: d.price, currency: 'RUB',
        isNegotiable: d.isNegotiable ?? false, isExchange: false,
        year: d.year, mileage: d.mileage,
        bodyType: d.bodyType, fuelType: d.fuelType,
        transmission: d.transmission, drive: d.drive,
        color: d.color, condition: d.condition,
        enginePower: d.enginePower, engineVolume: d.engineVolume,
        ownersCount: d.ownersCount, customsCleared: true,
        regionId: city.regionId, regionName: city.region.name,
        cityId: city.id, cityName: city.name,
        vin: vehicleDocs.vin,
        govPlate: vehicleDocs.govPlate,
        hasPts: vehicleDocs.hasPts,
        ptsType: vehicleDocs.ptsType,
        lat: vehicleDocs.lat,
        lng: vehicleDocs.lng,
        attributes: {},
        status: ListingStatus.PUBLISHED,
        publishedAt,
        expiresAt: new Date(publishedAt.getTime() + 60 * 24 * 3600 * 1000),
        photos: { create: photos },
      },
    });
    created++;
  }

  console.log(`[demo-listings] created=${created} updated=${updated} missing=${missing} total=${D.length}`);
}

main()
  .catch((e: unknown) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
