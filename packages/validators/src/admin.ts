import { z } from 'zod';
import { DateTime, Id, PageOf } from './common.js';
import {
  BodyType,
  DriveType,
  FuelType,
  ListingStatus,
  Transmission,
  UserRole,
  UserStatus,
} from './enums.js';

export const ModerationConfigDto = z
  .object({
    premoderationEnabled: z.boolean(),
    newUserPremoderationCount: z.number().int().nonnegative(),
    autoApproveScoreBelow: z.number().min(0).max(1),
    autoRejectScoreAbove: z.number().min(0).max(1),
    perCategory: z.record(z.string(), z.unknown()),
    stopWords: z.array(z.string()),
    blacklistedPhones: z.array(z.string()),
    blacklistedEmails: z.array(z.string()),
    blacklistedIps: z.array(z.string()),
    updatedAt: DateTime,
  })
  .openapi('ModerationConfigDto');

export const UpdateModerationConfigRequest = ModerationConfigDto.partial().openapi(
  'UpdateModerationConfigRequest',
);

export const ModerationQueueQuery = z
  .object({
    status: ListingStatus.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
    // Оставить только «приоритетные»: высокий риск, дилеры, дорогие объявления.
    priorityOnly: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .transform((v) => v === true || v === 'true')
      .optional(),
  })
  .openapi('ModerationQueueQuery');

export const ModerationQueueItem = z
  .object({
    id: Id,
    title: z.string(),
    authorId: Id,
    authorName: z.string(),
    status: ListingStatus,
    fraudScore: z.number().nullable(),
    createdAt: DateTime,
  })
  .openapi('ModerationQueueItem');

export const ModerationQueueResponse =
  PageOf(ModerationQueueItem).openapi('ModerationQueueResponse');

export const ModerationDecisionRequest = z
  .object({
    reason: z.string().max(1000).optional(),
  })
  .openapi('ModerationDecisionRequest');

export const ModerationRejectRequest = z
  .object({
    reason: z.string().min(1).max(1000),
  })
  .openapi('ModerationRejectRequest');

// [admin-listings] Полный список объявлений для админки: любой статус,
// поиск по заголовку/номеру/автору. Публичный /listings отдаёт только PUBLISHED.
export const AdminListingListQuery = z
  .object({
    status: ListingStatus.optional(),
    q: z.string().trim().min(1).max(128).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .openapi('AdminListingListQuery');

export const AdminListingListItem = z
  .object({
    id: Id,
    shortId: z.string(),
    title: z.string(),
    price: z.string(),
    currency: z.string(),
    status: ListingStatus,
    kind: z.string(),
    year: z.number().int().nullable(),
    mileage: z.number().int().nullable(),
    cityName: z.string(),
    regionName: z.string(),
    createdAt: DateTime,
    publishedAt: DateTime.nullable(),
    moderatedAt: DateTime.nullable(),
    rejectReason: z.string().nullable(),
    fraudScore: z.number().nullable(),
    cover: z.object({ url: z.string() }).nullable(),
    author: z.object({ id: Id, email: z.string(), role: UserRole }),
    moderatedByEmail: z.string().nullable(),
  })
  .openapi('AdminListingListItem');

export const AdminListingListResponse = z
  .object({
    items: z.array(AdminListingListItem),
    total: z.number().int(),
    limit: z.number().int(),
    offset: z.number().int(),
    counts: z.record(z.string(), z.number().int()),
  })
  .openapi('AdminListingListResponse');

export const BanUserRequest = z
  .object({
    reason: z.string().min(1).max(1000),
    durationDays: z.number().int().min(1).max(3650).optional(),
  })
  .openapi('BanUserRequest');

export const AdminUserListItem = z
  .object({
    id: Id,
    email: z.string().email(),
    name: z.string(),
    role: UserRole,
    status: UserStatus,
    createdAt: DateTime,
    lastSeenAt: DateTime.nullable(),
  })
  .openapi('AdminUserListItem');

export const AdminUserListQuery = z
  .object({
    q: z.string().trim().min(1).max(128).optional(),
    status: UserStatus.optional(),
    role: UserRole.optional(),
    cursor: z.string().min(1).max(128).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .openapi('AdminUserListQuery');

export const AdminUserListResponse = PageOf(AdminUserListItem).openapi('AdminUserListResponse');

export const ChangeUserRoleRequest = z
  .object({
    role: UserRole,
    mfaCode: z.string().regex(/^\d{6}$/),
  })
  .openapi('ChangeUserRoleRequest');

// [admin-users] Смена роли без MFA: MFA в системе пока нет, поэтому контракт
// ChangeUserRoleRequest (SUPERADMIN + mfaCode) реализовать нельзя. Промежуточное
// правило: ADMIN/SUPERADMIN, нельзя менять себе и нельзя снять последнего ADMIN.
export const AdminUpdateUserRoleRequest = z
  .object({
    role: UserRole,
  })
  .openapi('AdminUpdateUserRoleRequest');

export const AuditLogItem = z
  .object({
    id: Id,
    actorId: Id,
    actorName: z.string(),
    action: z.string(),
    targetType: z.string().nullable(),
    targetId: z.string().nullable(),
    payload: z.record(z.string(), z.unknown()).nullable(),
    ip: z.string(),
    userAgent: z.string(),
    createdAt: DateTime,
  })
  .openapi('AuditLogItem');

export const AuditLogResponse = PageOf(AuditLogItem).openapi('AuditLogResponse');

// =============================================================================
// Admin: Catalog CRUD (Phase 2 — реализовано).
//
// [contract-change 2026-11-09] B4-стабы заменены реальными схемами под
// packages/db/prisma/schema.prisma: у Brand единое поле name (nameRu/nameEn/
// country в БД нет), Model привязана к brandId (годов выпуска в таблице нет),
// у Generation нет isCurrent, Trim (комплектации) появился впервые. Ссылки на
// родителя — по id (cuid2), как во всех остальных admin-эндпоинтах, а не по
// slug: slug меняется, id — нет.
// =============================================================================

const CatalogSlug = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Только латиница в lower-case, цифры и дефис');
const CatalogName = z.string().trim().min(1).max(128);
const CatalogUrl = z.string().url().max(2048);
// Годы в админском каталоге: ниже 1950 — заведомо мусор, выше 2027 — модели,
// которых ещё нет в продаже (каталог заполняется вручную, ошибки ввода видны).
const CatalogYear = z.number().int().min(1950).max(2027);
const CatalogListLimit = z.coerce.number().int().min(1).max(100).default(50);
const CatalogListOffset = z.coerce.number().int().min(0).default(0);
const CatalogSearch = z.string().trim().min(1).max(128).optional();

export const CreateBrandRequest = z
  .object({
    slug: CatalogSlug,
    name: CatalogName,
    logoUrl: CatalogUrl.nullable().optional(),
    popular: z.boolean().optional(),
    sortOrder: z.number().int().min(-1000).max(1000).optional(),
  })
  .openapi('CreateBrandRequest');

export const UpdateBrandRequest = CreateBrandRequest.partial().openapi('UpdateBrandRequest');

export const CreateModelRequest = z
  .object({
    brandId: Id,
    slug: CatalogSlug,
    name: CatalogName,
    bodyTypes: z.array(BodyType).min(1).max(BodyType.options.length),
  })
  .openapi('CreateModelRequest');

export const UpdateModelRequest = CreateModelRequest.partial().openapi('UpdateModelRequest');

export const CreateGenerationRequest = z
  .object({
    modelId: Id,
    name: CatalogName,
    yearStart: CatalogYear,
    yearEnd: CatalogYear.nullable().optional(),
    imageUrl: CatalogUrl.nullable().optional(),
  })
  .openapi('CreateGenerationRequest');

export const UpdateGenerationRequest =
  CreateGenerationRequest.partial().openapi('UpdateGenerationRequest');

export const CreateTrimRequest = z
  .object({
    generationId: Id,
    name: CatalogName,
    enginePower: z.number().int().min(1).max(2000).nullable().optional(),
    engineVolume: z.number().min(0.1).max(20).nullable().optional(),
    fuelType: FuelType,
    transmission: Transmission,
    drive: DriveType,
  })
  .openapi('CreateTrimRequest');

export const UpdateTrimRequest = CreateTrimRequest.partial().openapi('UpdateTrimRequest');

// ---- Admin catalog: списки и DTO ----
// Offset-пагинация разрешена контрактом для админки (docs/API.md → Базовое):
// каталог небольшой, а «прыжок на страницу» удобнее курсора при ручном
// наполнении.

export const AdminBrandListQuery = z
  .object({
    q: CatalogSearch,
    limit: CatalogListLimit,
    offset: CatalogListOffset,
  })
  .openapi('AdminBrandListQuery');

export const AdminModelListQuery = z
  .object({
    brandId: Id.optional(),
    q: CatalogSearch,
    limit: CatalogListLimit,
    offset: CatalogListOffset,
  })
  .openapi('AdminModelListQuery');

export const AdminGenerationListQuery = z
  .object({
    modelId: Id.optional(),
    q: CatalogSearch,
    limit: CatalogListLimit,
    offset: CatalogListOffset,
  })
  .openapi('AdminGenerationListQuery');

export const AdminTrimListQuery = z
  .object({
    generationId: Id.optional(),
    modelId: Id.optional(),
    q: CatalogSearch,
    limit: CatalogListLimit,
    offset: CatalogListOffset,
  })
  .openapi('AdminTrimListQuery');

const CatalogPage = z.object({
  total: z.number().int().nonnegative(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const AdminBrandItem = z
  .object({
    id: Id,
    slug: z.string(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    popular: z.boolean(),
    sortOrder: z.number().int(),
    modelsCount: z.number().int().nonnegative(),
    listingsCount: z.number().int().nonnegative(),
    createdAt: DateTime,
    updatedAt: DateTime,
  })
  .openapi('AdminBrandItem');

export const AdminBrandListResponse = z
  .object({ items: z.array(AdminBrandItem) })
  .merge(CatalogPage)
  .openapi('AdminBrandListResponse');

export const AdminModelItem = z
  .object({
    id: Id,
    brandId: Id,
    brandSlug: z.string(),
    brandName: z.string(),
    slug: z.string(),
    name: z.string(),
    bodyTypes: z.array(BodyType),
    generationsCount: z.number().int().nonnegative(),
    listingsCount: z.number().int().nonnegative(),
    createdAt: DateTime,
    updatedAt: DateTime,
  })
  .openapi('AdminModelItem');

export const AdminModelListResponse = z
  .object({ items: z.array(AdminModelItem) })
  .merge(CatalogPage)
  .openapi('AdminModelListResponse');

export const AdminGenerationItem = z
  .object({
    id: Id,
    modelId: Id,
    modelSlug: z.string(),
    modelName: z.string(),
    brandId: Id,
    brandSlug: z.string(),
    brandName: z.string(),
    name: z.string(),
    yearStart: z.number().int(),
    yearEnd: z.number().int().nullable(),
    imageUrl: z.string().nullable(),
    trimsCount: z.number().int().nonnegative(),
    listingsCount: z.number().int().nonnegative(),
    createdAt: DateTime,
    updatedAt: DateTime,
  })
  .openapi('AdminGenerationItem');

export const AdminGenerationListResponse = z
  .object({ items: z.array(AdminGenerationItem) })
  .merge(CatalogPage)
  .openapi('AdminGenerationListResponse');

export const AdminTrimItem = z
  .object({
    id: Id,
    generationId: Id,
    generationName: z.string(),
    modelId: Id,
    modelSlug: z.string(),
    modelName: z.string(),
    brandId: Id,
    brandSlug: z.string(),
    brandName: z.string(),
    name: z.string(),
    enginePower: z.number().int().nullable(),
    engineVolume: z.number().nullable(),
    fuelType: FuelType,
    transmission: Transmission,
    drive: DriveType,
    listingsCount: z.number().int().nonnegative(),
    createdAt: DateTime,
    updatedAt: DateTime,
  })
  .openapi('AdminTrimItem');

export const AdminTrimListResponse = z
  .object({ items: z.array(AdminTrimItem) })
  .merge(CatalogPage)
  .openapi('AdminTrimListResponse');

// ---- Geo (B4-stub) — реализация в отдельном треке, схемы прежние. ----

const SlugString = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const IsoRegion = z.string().regex(/^RU-[A-Z]{2,3}$/);
const SourceUrl = z.string().url();
const Latitude = z.number().min(-90).max(90);
const Longitude = z.number().min(-180).max(180);

// =============================================================================
// Admin: Geo CRUD (B4-stub).
// =============================================================================

export const CreateRegionRequest = z
  .object({
    isoCode: IsoRegion,
    nameRu: z.string().min(1).max(128),
    nameEn: z.string().min(1).max(128),
    federalDistrict: z.string().min(1).max(64).optional(),
    sourceUrl: SourceUrl.optional(),
  })
  .openapi('CreateRegionRequest');

export const UpdateRegionRequest = CreateRegionRequest.partial().openapi('UpdateRegionRequest');

export const CreateCityRequest = z
  .object({
    regionIso: IsoRegion,
    slug: SlugString,
    nameRu: z.string().min(1).max(128),
    lat: Latitude,
    lng: Longitude,
    population: z.number().int().min(0).optional(),
    sourceUrl: SourceUrl.optional(),
  })
  .openapi('CreateCityRequest');

export const UpdateCityRequest = CreateCityRequest.partial().openapi('UpdateCityRequest');

export const RegionIsoParam = z
  .object({ isoCode: IsoRegion })
  .openapi({ param: { name: 'isoCode', in: 'path' } });

// =============================================================================
// [phase-2.5 #1] AdminConfig — runtime key-value стор для модерационных и
// антифрод-флагов. ENV становится initial-default; БД — runtime источник.
// =============================================================================

export const AdminConfigEntry = z
  .object({
    key: z.string().min(1).max(128),
    value: z.unknown(),
    description: z.string().nullable(),
    updatedById: Id.nullable(),
    updatedAt: DateTime,
  })
  .openapi('AdminConfigEntry');

export const AdminConfigListResponse = z
  .object({
    items: z.array(AdminConfigEntry),
  })
  .openapi('AdminConfigListResponse');

export const UpdateAdminConfigEntry = z
  .object({
    key: z.string().min(1).max(128),
    value: z.unknown(),
  })
  .openapi('UpdateAdminConfigEntry');

export const UpdateAdminConfigRequest = z
  .object({
    entries: z.array(UpdateAdminConfigEntry).min(1).max(64),
  })
  .openapi('UpdateAdminConfigRequest');
