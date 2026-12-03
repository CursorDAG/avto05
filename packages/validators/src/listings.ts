import { z } from 'zod';
import { PromotionDto } from './billing.js';
import { DateTime, Id, Money, PageOf, ShortId } from './common.js';
import {
  BodyType,
  Condition,
  Currency,
  DriveType,
  FuelType,
  ListingKind,
  ListingStatus,
  PartCondition,
  PartOriginality,
  PtsType,
  Transmission,
  VehicleAccounting,
} from './enums.js';

export const ListingPhotoDto = z
  .object({
    id: Id,
    url: z.string().url(),
    thumbUrl: z.string().url(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    sortOrder: z.number().int(),
    blurredPlateUrl: z.string().url().nullable(),
  })
  .openapi('ListingPhotoDto');

export const ListingCore = z
  .object({
    title: z.string().min(8).max(120),
    description: z.string().min(20).max(8000),
    price: Money,
    currency: Currency.default('RUB'),
    isNegotiable: z.boolean().default(false),
    isExchange: z.boolean().default(false),

    brandId: Id.nullable(),
    modelId: Id.nullable(),
    generationId: Id.optional(),
    trimId: Id.optional(),

    year: z.number().int().min(1900).max(2100).nullable(),
    mileage: z.number().int().min(0).max(2_000_000).nullable(),
    vin: z
      .string()
      .regex(/^[A-HJ-NPR-Z0-9]{17}$/)
      .optional(),
    govPlate: z.string().max(16).optional(),
    bodyType: BodyType.nullable(),
    fuelType: FuelType.nullable(),
    transmission: Transmission.nullable(),
    drive: DriveType.nullable(),
    enginePower: z.number().int().min(1).max(2000).optional(),
    engineVolume: z.number().min(0.1).max(20).optional(),
    color: z.string().min(2).max(32).nullable(),
    ownersCount: z.number().int().min(0).max(20).optional(),
    hasPts: z.boolean().optional(),
    ptsType: PtsType.optional(),
    customsCleared: z.boolean().default(true),
    vehicleAccounting: VehicleAccounting.default('RU'),
    condition: Condition.nullable(),

    regionId: Id,
    cityId: Id,
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    // [contract-change 2026-10-31] Адрес/ориентир — необязательный текст для
    // карты объявления. Координат в форме нет, поэтому карта строится по адресу.
    address: z.string().trim().max(200).optional(),

    attributes: z.record(z.string(), z.unknown()).default({}),
  })
  .openapi('ListingCore');

// [contract-change 2026-12-03] Контактный телефон объявления — необязателен.
// Пустое значение = «номер не указан»: на карточке остаётся только кнопка
// «Написать продавцу», а номер продавец передаёт в чате. Заполненное значение
// принимается в любом человеческом формате и нормализуется в E.164 на API.
export const ListingContactPhone = z
  .string()
  .trim()
  .max(20, 'Слишком длинный номер')
  .regex(/^[+\d\s()-]+$/, 'Только цифры, пробелы, «+», скобки и дефис')
  .nullish();

export const CreateListingRequest = ListingCore.partial({
  title: true,
  description: true,
  price: true,
  brandId: true,
  modelId: true,
  year: true,
  mileage: true,
  bodyType: true,
  fuelType: true,
  transmission: true,
  drive: true,
  color: true,
  condition: true,
  regionId: true,
  cityId: true,
})
  .extend({
    categoryId: Id,
    title: z.string().min(1).max(120),
    contactPhone: ListingContactPhone,
  })
  .openapi('CreateListingRequest', {
    description:
      'Создание DRAFT: обязательны только categoryId и title. Остальные поля можно ' +
      'дозаполнить через PATCH перед submit. Полная валидация — на переходе DRAFT → SUBMITTED. ' +
      'contactPhone необязателен: без него объявление публикуется, но на карточке не будет звонка.',
  });

export const UpdateListingRequest = ListingCore.partial()
  .extend({ contactPhone: ListingContactPhone })
  .openapi('UpdateListingRequest');

export const ListingDto = ListingCore.extend({
  id: Id,
  shortId: ShortId,
  authorId: Id,
  categoryId: Id,
  brandName: z.string().nullable(),
  modelName: z.string().nullable(),
  generationName: z.string().nullable().optional(),
  regionName: z.string(),
  cityName: z.string(),
  status: ListingStatus,
  publishedAt: DateTime.nullable(),
  expiresAt: DateTime.nullable(),
  rejectReason: z.string().nullable(),
  viewsCount: z.number().int(),
  favoritesCount: z.number().int(),
  contactsCount: z.number().int(),
  // [contract-change 2026-12-03] Телефон объявления необязателен. Наружу
  // отдаём только факты: есть ли номер и подтверждён ли он площадкой —
  // этого хватает, чтобы показать заглушку «номера нет, напишите в чат» и
  // плашку «номер не подтверждён». Сам номер — через contact-reveal.
  hasContactPhone: z.boolean(),
  contactPhoneVerified: z.boolean(),
  // Телефон отдаётся только владельцу и модераторам (форма редактирования
  // должна показать текущее значение). Покупателю поле не приходит.
  contactPhone: z.string().nullable().optional(),
  // [contract-change 2026-10-31] Независимые продвижения: «Срочно» и «ТОП»
  // могут действовать одновременно, у каждого свой until. Mapper отдаёт
  // только актуальные на момент ответа записи.
  promotions: z.array(PromotionDto),
  photos: z.array(ListingPhotoDto),
  // [track-W12] Parts API — scalar поля запчастей. Для VEHICLE — kind=VEHICLE,
  // остальные null. compatibleVehicles — optional: возвращается только когда
  // загружено из БД (создание PART/WHEEL, getOne).
  kind: ListingKind.default('VEHICLE'),
  partCondition: PartCondition.nullable().optional(),
  partOriginality: PartOriginality.nullable().optional(),
  partNumber: z.string().nullable().optional(),
  partBrand: z.string().nullable().optional(),
  partCategorySlug: z.string().nullable().optional(),
  compatibleVehicles: z
    .array(
      z.object({
        brandId: Id,
        modelId: Id.nullable(),
        generationId: Id.nullable(),
        yearFrom: z.number().int().nullable(),
        yearTo: z.number().int().nullable(),
      }),
    )
    .optional(),
  createdAt: DateTime,
  updatedAt: DateTime,
}).openapi('ListingDto');

export const ListingListItem = ListingDto.pick({
  id: true,
  shortId: true,
  title: true,
  price: true,
  currency: true,
  year: true,
  mileage: true,
  bodyType: true,
  fuelType: true,
  transmission: true,
  engineVolume: true,
  enginePower: true,
  brandName: true,
  modelName: true,
  cityName: true,
  regionName: true,
  status: true,
  publishedAt: true,
  // [contract-change 2026-10-31] Для бейджей и таймеров на карточках.
  promotions: true,
  customsCleared: true,
  vehicleAccounting: true,
})
  .extend({
    // ListingListItem отдаётся только для PUBLISHED-объявлений (см. listPublic),
    // где базовые поля гарантированно заполнены. Переопределяем nullable из
    // ListingCore на non-null, чтобы не ломать существующих consumers (web,
    // mobile), которые получали non-null значения и до W1.
    brandName: z.string(),
    modelName: z.string(),
    cityName: z.string(),
    regionName: z.string(),
    year: z.number().int(),
    mileage: z.number().int(),
    bodyType: BodyType,
    fuelType: FuelType,
    transmission: Transmission,
    cover: ListingPhotoDto.nullable(),
  })
  .openapi('ListingListItem');

export const ListingListResponse = PageOf(ListingListItem).openapi('ListingListResponse');

export const ListingSimilarItem = ListingListItem.extend({
  score: z.number().int().optional(),
}).openapi('ListingSimilarItem', {
  description:
    'Элемент ленты похожих объявлений. Поле score — weighted relevance score (debug, optional).',
});

export const ListingSimilarQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(24).default(12),
  })
  .openapi('ListingSimilarQuery');

export const ListingSimilarResponse = z
  .object({
    items: z.array(ListingSimilarItem),
    page: z.object({
      nextCursor: z.string().nullable(),
      limit: z.number().int(),
    }),
    cached: z.boolean().optional(),
    generatedAt: DateTime.optional(),
  })
  .openapi('ListingSimilarResponse', {
    description:
      'Похожие объявления. Обратно-совместимо с ListingListResponse (items + page). Поля cached / generatedAt — optional, per-item score — optional.',
  });

export const PhotoUploadUrlRequest = z
  .object({
    contentType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
    contentLength: z
      .number()
      .int()
      .positive()
      .max(10 * 1024 * 1024),
  })
  .openapi('PhotoUploadUrlRequest', {
    description: 'Условия presigned PUT: тип и размер файла (≤10MB).',
  });

export const PhotoUploadUrlResponse = z
  .object({
    uploadUrl: z.string().url(),
    fileKey: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
    expiresAt: DateTime,
  })
  .openapi('PhotoUploadUrlResponse');

export const ConfirmPhotoRequest = z
  .object({
    fileKey: z.string().min(1),
    sortOrder: z.number().int().min(0).max(50).default(0),
  })
  .openapi('ConfirmPhotoRequest');

export const ReorderPhotosRequest = z
  .object({ orderedIds: z.array(Id).min(1).max(50) })
  .openapi('ReorderPhotosRequest');

export const SubmitListingResponse = z
  .object({
    id: Id,
    status: ListingStatus,
    requiresPhoneVerification: z.boolean(),
  })
  .openapi('SubmitListingResponse');

export const PromoteListingRequest = z
  .object({ tariffCode: z.string().min(1).max(64) })
  .openapi('PromoteListingRequest');

export const PromoteListingResponse = z
  .object({
    orderId: Id,
    paymentUrl: z.string().url(),
  })
  .openapi('PromoteListingResponse');

export const ListingPriceHistoryItem = z
  .object({
    price: Money,
    currency: Currency,
    changedAt: DateTime,
  })
  .openapi('ListingPriceHistoryItem');

export const ListingPriceHistoryResponse = z
  .object({ items: z.array(ListingPriceHistoryItem) })
  .openapi('ListingPriceHistoryResponse');

export const ContactRevealSource = z.enum(['LISTING_PHONE', 'VERIFIED_PHONE', 'DEALER_PROFILE']);

export const ContactRevealResponse = z
  .object({
    phone: z.string(),
    phoneFormatted: z.string(),
    source: ContactRevealSource,
    // [contract-change 2026-12-03] Подтверждён ли номер площадкой. false —
    // продавец указал номер сам, его никто не проверял: показываем предупреждение.
    verified: z.boolean(),
    revealedAt: DateTime,
  })
  .openapi('ContactRevealResponse', {
    description:
      'Раскрытие контактного телефона объявления. Приоритет — телефон, указанный в ' +
      'объявлении (source=LISTING_PHONE|VERIFIED_PHONE), затем контакт активного ' +
      'DealerProfile (DEALER_PROFILE). Если номера нет вовсе — 404 contact_phone_missing. ' +
      'Каждый успешный вызов инкрементирует Listing.contactsCount.',
  });
