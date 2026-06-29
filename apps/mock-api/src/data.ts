// Реалистичные данные для mock-api.

import { nanoid } from "nanoid";

export interface CityInfo {
  id: string;
  name: string;
  regionId: string;
  regionName: string;
  regionIso: string;
  lat: number;
  lng: number;
  population: number;
}

export interface RegionInfo {
  id: string;
  iso: string;
  name: string;
}

export const REGIONS: RegionInfo[] = [
  { id: nanoid(20), iso: "RU-DA", name: "Дагестан" },
  { id: nanoid(20), iso: "RU-ST", name: "Ставропольский край" },
  { id: nanoid(20), iso: "RU-KB", name: "Кабардино-Балкария" },
  { id: nanoid(20), iso: "RU-SE", name: "Северная Осетия" },
  { id: nanoid(20), iso: "RU-IN", name: "Ингушетия" },
  { id: nanoid(20), iso: "RU-AD", name: "Адыгея" },
  { id: nanoid(20), iso: "RU-KRA", name: "Краснодарский край" },
  { id: nanoid(20), iso: "RU-MOW", name: "Москва" },
  { id: nanoid(20), iso: "RU-SPB", name: "Санкт-Петербург" },
  { id: nanoid(20), iso: "RU-CE", name: "Чечня" },
];

export const CITIES: CityInfo[] = [
  { id: nanoid(20), name: "Махачкала", regionId: REGIONS[0].id, regionName: "Дагестан", regionIso: "RU-DA", lat: 42.9849, lng: 47.5047, population: 650000 },
  { id: nanoid(20), name: "Дербент", regionId: REGIONS[0].id, regionName: "Дагестан", regionIso: "RU-DA", lat: 42.0547, lng: 48.2886, population: 120000 },
  { id: nanoid(20), name: "Хасавюрт", regionId: REGIONS[0].id, regionName: "Дагестан", regionIso: "RU-DA", lat: 43.2439, lng: 46.6503, population: 150000 },
  { id: nanoid(20), name: "Буйнакск", regionId: REGIONS[0].id, regionName: "Дагестан", regionIso: "RU-DA", lat: 42.7706, lng: 47.2792, population: 70000 },
  { id: nanoid(20), name: "Кизилюрт", regionId: REGIONS[0].id, regionName: "Дагестан", regionIso: "RU-DA", lat: 43.2481, lng: 46.6931, population: 62000 },
  { id: nanoid(20), name: "Кизляр", regionId: REGIONS[0].id, regionName: "Дагестан", regionIso: "RU-DA", lat: 44.3433, lng: 46.5933, population: 55000 },
  { id: nanoid(20), name: "Грозный", regionId: REGIONS[9].id, regionName: "Чечня", regionIso: "RU-CE", lat: 43.3179, lng: 45.6981, population: 330000 },
  { id: nanoid(20), name: "Ставрополь", regionId: REGIONS[1].id, regionName: "Ставропольский край", regionIso: "RU-ST", lat: 45.0428, lng: 41.9734, population: 450000 },
  { id: nanoid(20), name: "Нальчик", regionId: REGIONS[2].id, regionName: "Кабардино-Балкария", regionIso: "RU-KB", lat: 43.4748, lng: 43.5911, population: 240000 },
  { id: nanoid(20), name: "Владикавказ", regionId: REGIONS[3].id, regionName: "Северная Осетия", regionIso: "RU-SE", lat: 43.0116, lng: 44.6872, population: 305000 },
  { id: nanoid(20), name: "Майкоп", regionId: REGIONS[5].id, regionName: "Адыгея", regionIso: "RU-AD", lat: 44.6098, lng: 40.1013, population: 180000 },
  { id: nanoid(20), name: "Краснодар", regionId: REGIONS[6].id, regionName: "Краснодарский край", regionIso: "RU-KRA", lat: 45.0353, lng: 38.9753, population: 1000000 },
  { id: nanoid(20), name: "Сочи", regionId: REGIONS[6].id, regionName: "Краснодарский край", regionIso: "RU-KRA", lat: 43.5855, lng: 39.7231, population: 450000 },
  { id: nanoid(20), name: "Москва", regionId: REGIONS[7].id, regionName: "Москва", regionIso: "RU-MOW", lat: 55.7558, lng: 37.6173, population: 13000000 },
  { id: nanoid(20), name: "Санкт-Петербург", regionId: REGIONS[8].id, regionName: "Санкт-Петербург", regionIso: "RU-SPB", lat: 59.9343, lng: 30.3351, population: 5600000 },
];

export interface ModelInfo {
  name: string;
  bodyTypes: string[];
  yearStart?: number;
}

export interface BrandInfo {
  name: string;
  slug: string;
  models: Record<string, ModelInfo>;
  popular: boolean;
  sortOrder: number;
}

export const BRANDS: BrandInfo[] = [
  { name: "Toyota", slug: "toyota", popular: true, sortOrder: 1, models: { camry: { name: "Camry", bodyTypes: ["SEDAN"]}, corolla: { name: "Corolla", bodyTypes: ["SEDAN", "HATCHBACK"]}, rav4: { name: "RAV4", bodyTypes: ["SUV", "CROSSOVER"]}, landcruiser: { name: "Land Cruiser", bodyTypes: ["SUV"]}, prius: { name: "Prius", bodyTypes: ["HATCHBACK"]} } },
  { name: "Hyundai", slug: "hyundai", popular: true, sortOrder: 2, models: { solaris: { name: "Solaris", bodyTypes: ["SEDAN"]}, sonata: { name: "Sonata", bodyTypes: ["SEDAN"]}, tucson: { name: "Tucson", bodyTypes: ["CROSSOVER"]}, creta: { name: "Creta", bodyTypes: ["CROSSOVER"]} } },
  { name: "Kia", slug: "kia", popular: true, sortOrder: 3, models: { rio: { name: "Rio", bodyTypes: ["SEDAN", "HATCHBACK"]}, sportage: { name: "Sportage", bodyTypes: ["CROSSOVER"]}, cerato: { name: "Cerato", bodyTypes: ["SEDAN"]}, k5: { name: "K5", bodyTypes: ["SEDAN"]} } },
  { name: "LADA (ВАЗ)", slug: "lada", popular: true, sortOrder: 4, models: { granta: { name: "Granta", bodyTypes: ["SEDAN"]}, vesta: { name: "Vesta", bodyTypes: ["SEDAN", "WAGON"]}, narva: { name: "Niva Travel", bodyTypes: ["SUV"]} } },
  { name: "Volkswagen", slug: "volkswagen", popular: true, sortOrder: 5, models: { polo: { name: "Polo", bodyTypes: ["SEDAN"]}, golf: { name: "Golf", bodyTypes: ["HATCHBACK"]}, tiguan: { name: "Tiguan", bodyTypes: ["CROSSOVER"]}, passat: { name: "Passat", bodyTypes: ["SEDAN"]} } },
  { name: "BMW", slug: "bmw", popular: true, sortOrder: 6, models: { "3-series": { name: "3 Series", bodyTypes: ["SEDAN"]}, "5-series": { name: "5 Series", bodyTypes: ["SEDAN"]}, x3: { name: "X3", bodyTypes: ["CROSSOVER"]}, x5: { name: "X5", bodyTypes: ["SUV"]} } },
  { name: "Mercedes-Benz", slug: "mercedes-benz", popular: true, sortOrder: 7, models: { c: { name: "C-Class", bodyTypes: ["SEDAN"]}, e: { name: "E-Class", bodyTypes: ["SEDAN"]}, glc: { name: "GLC", bodyTypes: ["CROSSOVER"]} } },
  { name: "Honda", slug: "honda", popular: true, sortOrder: 8, models: { crv: { name: "CR-V", bodyTypes: ["CROSSOVER"]}, accord: { name: "Accord", bodyTypes: ["SEDAN"]} } },
  { name: "Nissan", slug: "nissan", popular: true, sortOrder: 9, models: { qashqai: { name: "Qashqai", bodyTypes: ["CROSSOVER"]}, xtrail: { name: "X-Trail", bodyTypes: ["SUV"]} } },
  { name: "Renault", slug: "renault", popular: true, sortOrder: 10, models: { logan: { name: "Logan", bodyTypes: ["SEDAN"]}, duster: { name: "Duster", bodyTypes: ["CROSSOVER"]}, sandero: { name: "Sandero", bodyTypes: ["SEDAN", "HATCHBACK"]}, kaptur: { name: "Kaptur", bodyTypes: ["CROSSOVER"]}, arkana: { name: "Arkana", bodyTypes: ["COUPE"]} } },
  { name: "Haval", slug: "haval", popular: true, sortOrder: 11, models: { jolion: { name: "Jolion", bodyTypes: ["CROSSOVER"], yearStart: 2021 }, f7: { name: "F7", bodyTypes: ["CROSSOVER"], yearStart: 2019 }, h9: { name: "H9", bodyTypes: ["SUV"], yearStart: 2015 } } },
  { name: "Chery", slug: "chery", popular: true, sortOrder: 12, models: { tiggo: { name: "Tiggo 4 Pro", bodyTypes: ["CROSSOVER"], yearStart: 2018 }, tiggo7: { name: "Tiggo 7 Pro Max", bodyTypes: ["CROSSOVER"], yearStart: 2021 }, tiggo8: { name: "Tiggo 8 Pro", bodyTypes: ["SUV"], yearStart: 2021 } } },
  { name: "Geely", slug: "geely", popular: true, sortOrder: 13, models: { coolray: { name: "Coolray", bodyTypes: ["CROSSOVER"], yearStart: 2019 }, atlas: { name: "Atlas Pro", bodyTypes: ["SUV"], yearStart: 2020 }, monopark: { name: "Monjaro", bodyTypes: ["SUV"], yearStart: 2022 } } },
  { name: "Ford", slug: "ford", popular: true, sortOrder: 14, models: { focus: { name: "Focus", bodyTypes: ["SEDAN", "HATCHBACK"]}, ranger: { name: "Ranger", bodyTypes: ["PICKUP"]}, explorer: { name: "Explorer", bodyTypes: ["SUV"]} } },
  { name: "Mitsubishi", slug: "mitsubishi", popular: true, sortOrder: 15, models: { outrander: { name: "Outlander", bodyTypes: ["CROSSOVER"]}, asx: { name: "ASX", bodyTypes: ["CROSSOVER"]}, pajero: { name: "Pajero", bodyTypes: ["SUV"]} } },
];

const BODY_TYPES = ["SEDAN", "HATCHBACK", "WAGON", "SUV", "CROSSOVER", "COUPE", "PICKUP", "MINIVAN"] as const;
const FUEL_TYPES = ["PETROL", "DIESEL", "HYBRID", "ELECTRIC"] as const;
const TRANSMISSIONS = ["MANUAL", "AUTOMATIC", "ROBOT", "CVT"] as const;
const DRIVE_TYPES = ["FWD", "RWD", "AWD"] as const;
const COLORS = ["Чёрный", "Белый", "Серебристый", "Серый", "Тёмно-синий", "Красный", "Зелёный", "Коричневый"];

// Pre-resolve index access to satisfy strict TS.
const REGION_0 = REGIONS[0]!;

// Deterministic seeded RNG so LISTINGS is stable across module reloads.
class SeededRng {
  private s: number;
  constructor(seed = 42) { this.s = seed; }
  next() { this.s = (this.s * 1664525 + 1013904223) & 0xffffffff; return (this.s >>> 0) / 0x100000000; }
  int(min: number, max: number) { return Math.floor(this.next() * (max - min + 1)) + min; }
}
const rng = new SeededRng(42);

export function rand<T>(arr: readonly T[]): T { return arr[rng.int(0, arr.length - 1)]!; }
export function randInt(min: number, max: number): number { return rng.int(min, max); }

export interface ListingData {
  id: string; shortId: string; title: string; description: string;
  price: number; year: number; mileage: number;
  bodyType: string; fuelType: string; transmission: string; drive: string; color: string;
  brand: BrandInfo; model: ModelInfo; city: CityInfo; region: RegionInfo;
  publishedAt: Date;
}

function genPrice(brand: BrandInfo, bodyType: string, year: number): number {
  const brandBase: Record<string, number> = {
    "LADA (ВАЗ)": 500000, "Renault": 700000,
    "Hyundai": 850000, "Kia": 850000, "Geely": 1000000, "Chery": 950000,
    "Volkswagen": 1000000, "Honda": 1000000, "Nissan": 900000, "Ford": 900000,
    "Mitsubishi": 950000, "Toyota": 1100000,
    "BMW": 1300000, "Mercedes-Benz": 1400000,
    "Haval": 1000000, "Lexus": 1600000,
  };
  const base: Record<string, number> = {
    SEDAN: 1400000, HATCHBACK: 1200000, WAGON: 1400000,
    SUV: 2800000, CROSSOVER: 2300000, COUPE: 1800000,
    PICKUP: 3000000, MINIVAN: 1400000,
  };
  const y = year;
  const yearMult = y >= 2023 ? 1.0 : y >= 2020 ? 0.85 : y >= 2017 ? 0.7 : y >= 2014 ? 0.55 : y >= 2010 ? 0.42 : 0.32;
  const modelBase = brandBase[brand.name] || 700000;
  return Math.round((base[bodyType] || 600000) * yearMult * (modelBase / 700000) + randInt(-15000, 15000));
}

function genDescription(brand: BrandInfo, model: ModelInfo, year: number): string {
  const extras = ["Климат-контроль, подогрев сидений", "Полный привод, автомат", "Круиз-контроль, камера заднего вида", "Оригинальный пробег, не битый", "Вложений не требует", "Зимняя резина в подарок", "Сервисная книжка, ТО у дилера"];
  return `Продаю ${brand.name} ${model.name} ${year} года выпуска. ${extras.sort(() => Math.random() - 0.5).slice(0, randInt(2, 4)).join(". ")}. Звоните, отвечу на все вопросы.`;
}

export interface PartListingData {
  id: string; shortId: string; title: string; description: string;
  price: number; condition: string; originality: string;
  partCategorySlug: string; partBrand: string;
  compatibleVehicles: Array<{ brandId: string; modelId: string | null }>;
  city: CityInfo; region: RegionInfo;
  publishedAt: Date;
}

export const PARTS: PartListingData[] = [
  // Двигатель
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Масло моторное Mobil 1 5W-40 5л", description: "Синтетическое масло для бензиновых двигателей. Оригинальная упаковка, срок годности до 2028 года.", price: 4800, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/oil", partBrand: "Mobil", compatibleVehicles: [{ brandId: nanoid(20), modelId: null }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Свечи зажигания NGK BKR6EIX-11 комплект", description: "Иридиевые свечи зажигания. Комплект 4 шт. Подходит для большинства японских авто.", price: 2400, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/engine", partBrand: "NGK", compatibleVehicles: [{ brandId: nanoid(20), modelId: null }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Ремень ГРМ Gates PowerGrip комплект", description: "Комплект ремень + ролики. Подходит для Toyota Corolla 1.6 2ZR-FE.", price: 6500, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/engine", partBrand: "Gates", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Термостат BMW E90 57264 оригинал", description: "Оригинальный термостат для BMW 3 серии E90. Температура открытия 82 градуса.", price: 3200, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/engine", partBrand: "Bmw", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Подшипник ступичный SKF VKBA 3650", description: "Ступичный подшипник для передней оси. Качество Швеции.", price: 4100, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/suspension", partBrand: "SKF", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  // Тормоза
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Тормозные колодки Brembo P 85 075 комплект", description: "Передние тормозные колодки. Оригинальный комплект для Hyundai Sonata.", price: 3800, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/brakes", partBrand: "Brembo", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Тормозной диск TRW DF4388 вентилируемый", description: "Вентилируемый тормозной диск 308мм. Передний, для Kia Sportage.", price: 4500, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/brakes", partBrand: "TRW", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Колодки тормозные задние Febi 204250", description: "Задние колодки, керамические. Низкий износ, минимум пыли на дисках.", price: 1800, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/brakes", partBrand: "Febi Bilstein", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  // Фильтры
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Фильтр масляный Mann W 712/95", description: "Масляный фильтр для VAG группы. VW Golf, Skoda Octavia, Audi A3.", price: 650, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/filters", partBrand: "Mann-Filter", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Фильтр воздушный Bosch F 026 400 054", description: "Воздушный фильтр для двигателя. Подходит для многих моделей Toyota.", price: 890, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/filters", partBrand: "Bosch", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  // Подвеска
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Амортизатор передний Sachs 313 742", description: "Газомасляный амортизатор. Усиленная конструкция для плохих дорог.", price: 5200, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/suspension", partBrand: "Sachs", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Рычаг передний NRF 5043200", description: "Рычаг подвески передний левый. Оригинальная геометрия.", price: 3600, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/suspension", partBrand: "NRF", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Рулевая тяга Luk 623 3218 комплект", description: "Рулевая тяга с шаровой опорой. Комплект 2 шт.", price: 4800, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/suspension", partBrand: "Luk", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  // Кузов
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Бампер передний Hyundai Solaris 2017+ серый", description: "Бампер неокрашенный. Под покраску. Оригинал.", price: 8900, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/body", partBrand: "Hyundai", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Фара правая Kia Rio 4 поколение", description: "Фара правая с LED дневными ходовыми огнями. Б/у, отличное состояние.", price: 6500, condition: "USED", originality: "ORIGINAL", partCategorySlug: "parts/lighting", partBrand: "Kia", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Капот Toyota Camry XV70 оригинал", description: "Капот не гнутый. Б/у, состояние хорошее. Требуется покраска.", price: 12000, condition: "USED", originality: "ORIGINAL", partCategorySlug: "parts/body", partBrand: "Toyota", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  // Электрика
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Аккумулятор Varta Blue Dynamic 60Ah", description: "Новый аккумулятор. Гарантия 2 года. Для европейского климата.", price: 7200, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/electronics", partBrand: "Varta", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Генератор Denso DGN0697 восстановленный", description: "Восстановленный генератор с гарантией. Пробег не учитывался.", price: 9500, condition: "USED", originality: "ORIGINAL", partCategorySlug: "parts/electronics", partBrand: "Denso", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  // Выхлопная система
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Глушитель задний Valeo 12345", description: "Основной глушитель. Хром. Подходит для Renault Logan 1.4/1.6.", price: 3400, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/exhaust", partBrand: "Valeo", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  // Трансмиссия
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Сцепление в сборе Luk 624 3140 03 комплект", description: "Комплект сцепления: корзина + диск + выжимной. Для Honda CR-V.", price: 14500, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/transmission", partBrand: "Luk", compatibleVehicles: [{ brandId: nanoid(20), modelId: nanoid(20) }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
  { id: nanoid(20), shortId: nanoid(8).toUpperCase(), title: "Масло АКФ Dexron VI 4л оригинал", description: "Автоматическая трансмиссионная жидкость. Подходит для большинства АКПП.", price: 3100, condition: "NEW", originality: "ORIGINAL", partCategorySlug: "parts/oil", partBrand: "Dexron", compatibleVehicles: [{ brandId: nanoid(20), modelId: null }], city: rand(CITIES), region: REGION_0, publishedAt: new Date(Date.now() - randInt(0, 14) * 86400000) },
];

export const LISTINGS: ListingData[] = (() => {
  const result: ListingData[] = [];
  for (let i = 0; i < 120; i++) {
    const brand = rand(BRANDS);
    const modelKeys = Object.keys(brand.models);
    const model = brand.models[modelKeys[randInt(0, modelKeys.length - 1)]!]!;
    const bodyType = rand(model.bodyTypes);
    const minYear = Math.max(2008, model.yearStart ?? 2008);
    const year = randInt(minYear, 2025);
    const mileage = Math.max(500, (2025 - year) * randInt(10000, 30000));
    const city = rand(CITIES);
    const region = REGIONS.find(r => r.iso === city.regionIso) || REGION_0;
    result.push({
      id: nanoid(20), shortId: nanoid(8).toUpperCase(),
      title: `${brand.name} ${model.name}, ${year}`,
      description: genDescription(brand, model, year),
      price: genPrice(brand, bodyType, year), year, mileage,
      bodyType, fuelType: rand(FUEL_TYPES), transmission: rand(TRANSMISSIONS), drive: rand(DRIVE_TYPES),
      color: rand(COLORS), brand, model, city,
      region: { ...region, id: city.regionId, name: city.regionName },
      publishedAt: new Date(Date.now() - randInt(0, 30) * 86400000),
    });
  }
  return result;
})();
