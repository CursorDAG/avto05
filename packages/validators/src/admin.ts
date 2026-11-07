import { z } from "zod";
import { DateTime, Id, PageOf } from "./common.js";
import { BodyType, ListingStatus, UserRole, UserStatus } from "./enums.js";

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
  .openapi("ModerationConfigDto");

export const UpdateModerationConfigRequest = ModerationConfigDto.partial().openapi(
  "UpdateModerationConfigRequest",
);

export const ModerationQueueQuery = z
  .object({
    status: ListingStatus.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
    // Оставить только «приоритетные»: высокий риск, дилеры, дорогие объявления.
    priorityOnly: z
      .union([z.boolean(), z.enum(["true", "false"])])
      .transform((v) => v === true || v === "true")
      .optional(),
  })
  .openapi("ModerationQueueQuery");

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
  .openapi("ModerationQueueItem");

export const ModerationQueueResponse = PageOf(ModerationQueueItem).openapi(
  "ModerationQueueResponse",
);

export const ModerationDecisionRequest = z
  .object({
    reason: z.string().max(1000).optional(),
  })
  .openapi("ModerationDecisionRequest");

export const ModerationRejectRequest = z
  .object({
    reason: z.string().min(1).max(1000),
  })
  .openapi("ModerationRejectRequest");

// [admin-listings] Полный список объявлений для админки: любой статус,
// поиск по заголовку/номеру/автору. Публичный /listings отдаёт только PUBLISHED.
export const AdminListingListQuery = z
  .object({
    status: ListingStatus.optional(),
    q: z.string().trim().min(1).max(128).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .openapi("AdminListingListQuery");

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
  .openapi("AdminListingListItem");

export const AdminListingListResponse = z
  .object({
    items: z.array(AdminListingListItem),
    total: z.number().int(),
    limit: z.number().int(),
    offset: z.number().int(),
    counts: z.record(z.string(), z.number().int()),
  })
  .openapi("AdminListingListResponse");

export const BanUserRequest = z
  .object({
    reason: z.string().min(1).max(1000),
    durationDays: z.number().int().min(1).max(3650).optional(),
  })
  .openapi("BanUserRequest");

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
  .openapi("AdminUserListItem");

export const AdminUserListQuery = z
  .object({
    q: z.string().trim().min(1).max(128).optional(),
    status: UserStatus.optional(),
    role: UserRole.optional(),
    cursor: z.string().min(1).max(128).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .openapi("AdminUserListQuery");

export const AdminUserListResponse = PageOf(AdminUserListItem).openapi("AdminUserListResponse");

export const ChangeUserRoleRequest = z
  .object({
    role: UserRole,
    mfaCode: z.string().regex(/^\d{6}$/),
  })
  .openapi("ChangeUserRoleRequest");

// [admin-users] Смена роли без MFA: MFA в системе пока нет, поэтому контракт
// ChangeUserRoleRequest (SUPERADMIN + mfaCode) реализовать нельзя. Промежуточное
// правило: ADMIN/SUPERADMIN, нельзя менять себе и нельзя снять последнего ADMIN.
export const AdminUpdateUserRoleRequest = z
  .object({
    role: UserRole,
  })
  .openapi("AdminUpdateUserRoleRequest");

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
  .openapi("AuditLogItem");

export const AuditLogResponse = PageOf(AuditLogItem).openapi("AuditLogResponse");

// =============================================================================
// Admin: Catalog CRUD (B4-stub).
//
// Контракт зафиксирован треком B; реализация (контроллеры, бизнес-правила,
// audit-log записи) — в треке E. До этого момента apps/api возвращает 501.
// =============================================================================

const SlugString = z.string().min(1).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const IsoRegion = z.string().regex(/^RU-[A-Z]{2,3}$/);
const Country = z.string().length(2).regex(/^[A-Z]{2}$/);
const SourceUrl = z.string().url();
const Year = z.number().int().min(1900).max(2100);
const Latitude = z.number().min(-90).max(90);
const Longitude = z.number().min(-180).max(180);

export const CreateBrandRequest = z
  .object({
    slug: SlugString,
    nameRu: z.string().min(1).max(128),
    nameEn: z.string().min(1).max(128),
    country: Country,
    sourceUrl: SourceUrl.optional(),
  })
  .openapi("CreateBrandRequest");

export const UpdateBrandRequest = CreateBrandRequest.partial().openapi("UpdateBrandRequest");

export const CreateModelRequest = z
  .object({
    brandSlug: SlugString,
    slug: SlugString,
    name: z.string().min(1).max(128),
    bodyTypes: z.array(BodyType).min(1),
    yearStart: Year,
    yearEnd: Year.optional(),
    sourceUrl: SourceUrl.optional(),
  })
  .openapi("CreateModelRequest");

export const UpdateModelRequest = CreateModelRequest.partial().openapi("UpdateModelRequest");

export const CreateGenerationRequest = z
  .object({
    brandSlug: SlugString,
    modelSlug: SlugString,
    name: z.string().min(1).max(128),
    yearStart: Year,
    yearEnd: Year.optional(),
    isCurrent: z.boolean(),
    sourceUrl: SourceUrl.optional(),
  })
  .openapi("CreateGenerationRequest");

export const UpdateGenerationRequest = CreateGenerationRequest.partial().openapi(
  "UpdateGenerationRequest",
);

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
  .openapi("CreateRegionRequest");

export const UpdateRegionRequest = CreateRegionRequest.partial().openapi("UpdateRegionRequest");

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
  .openapi("CreateCityRequest");

export const UpdateCityRequest = CreateCityRequest.partial().openapi("UpdateCityRequest");

export const RegionIsoParam = z
  .object({ isoCode: IsoRegion })
  .openapi({ param: { name: "isoCode", in: "path" } });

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
  .openapi("AdminConfigEntry");

export const AdminConfigListResponse = z
  .object({
    items: z.array(AdminConfigEntry),
  })
  .openapi("AdminConfigListResponse");

export const UpdateAdminConfigEntry = z
  .object({
    key: z.string().min(1).max(128),
    value: z.unknown(),
  })
  .openapi("UpdateAdminConfigEntry");

export const UpdateAdminConfigRequest = z
  .object({
    entries: z.array(UpdateAdminConfigEntry).min(1).max(64),
  })
  .openapi("UpdateAdminConfigRequest");
