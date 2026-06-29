// DTO-типы Avto05.ru. Все типы выводятся из Zod-схем @avto05/validators.
// Принцип: types follow validators — ручных интерфейсов здесь не появляется.

import type { z } from "zod";
import * as V from "@avto05/validators";

// ---- Common ----
export type ProblemJson = z.infer<typeof V.ProblemJson>;
export type Pagination = z.infer<typeof V.PaginationQuery>;
export type PaginationMeta = z.infer<typeof V.PaginationMeta>;

// ---- Enums ----
export type UserRole = z.infer<typeof V.UserRole>;
export type UserStatus = z.infer<typeof V.UserStatus>;
export type OtpPurpose = z.infer<typeof V.OtpPurpose>;
export type OtpChannel = z.infer<typeof V.OtpChannel>;
export type ListingStatus = z.infer<typeof V.ListingStatus>;
export type BodyType = z.infer<typeof V.BodyType>;
export type FuelType = z.infer<typeof V.FuelType>;
export type Transmission = z.infer<typeof V.Transmission>;
export type DriveType = z.infer<typeof V.DriveType>;
export type PromotionType = z.infer<typeof V.PromotionType>;
export type PtsType = z.infer<typeof V.PtsType>;
export type Condition = z.infer<typeof V.Condition>;
export type Currency = z.infer<typeof V.Currency>;
export type ReviewType = z.infer<typeof V.ReviewType>;
export type ReviewStatus = z.infer<typeof V.ReviewStatus>;
export type ReportStatus = z.infer<typeof V.ReportStatus>;
export type OrderStatus = z.infer<typeof V.OrderStatus>;
export type ListingSort = z.infer<typeof V.ListingSort>;
export type DevicePlatform = z.infer<typeof V.DevicePlatform>;

// ---- Auth ----
export type RegisterDto = z.infer<typeof V.RegisterRequest>;
export type RegisterResultDto = z.infer<typeof V.RegisterResponse>;
export type LoginDto = z.infer<typeof V.LoginRequest>;
export type LoginResultDto = z.infer<typeof V.LoginResponse>;
export type RefreshDto = z.infer<typeof V.RefreshRequest>;
export type TokenPairDto = z.infer<typeof V.TokenPair>;
export type EmailVerifyDto = z.infer<typeof V.EmailVerifyRequest>;
export type EmailResendDto = z.infer<typeof V.EmailResendRequest>;
export type PasswordForgotDto = z.infer<typeof V.PasswordForgotRequest>;
export type PasswordResetDto = z.infer<typeof V.PasswordResetRequest>;
export type PasswordChangeDto = z.infer<typeof V.PasswordChangeRequest>;

// ---- Users ----
export type UserDto = z.infer<typeof V.UserPrivate>;
export type PublicUserDto = z.infer<typeof V.UserPublic>;
export type UpdateMeDto = z.infer<typeof V.UpdateMeRequest>;
export type ChangeEmailDto = z.infer<typeof V.ChangeEmailRequest>;
export type ConfirmEmailChangeDto = z.infer<typeof V.ConfirmEmailChangeRequest>;
export type AvatarUploadUrlDto = z.infer<typeof V.AvatarUploadUrlResponse>;
export type ConfirmAvatarDto = z.infer<typeof V.ConfirmAvatarRequest>;
export type ConfirmAvatarResultDto = z.infer<typeof V.ConfirmAvatarResponse>;
export type VerifiedPhoneDto = z.infer<typeof V.VerifiedPhoneDto>;
export type NotificationPreferenceDto = z.infer<typeof V.NotificationPreferenceDto>;
export type UpdateNotificationPreferenceDto = z.infer<
  typeof V.UpdateNotificationPreferenceRequest
>;
export type NotificationDto = z.infer<typeof V.NotificationDto>;
export type RegisterDeviceDto = z.infer<typeof V.RegisterDeviceRequest>;
export type DeviceDto = z.infer<typeof V.DeviceDto>;

// ---- Verification ----
export type PhoneStartDto = z.infer<typeof V.PhoneStartRequest>;
export type PhoneStartResultDto = z.infer<typeof V.PhoneStartResponse>;
export type PhoneConfirmDto = z.infer<typeof V.PhoneConfirmRequest>;
export type PhoneConfirmResultDto = z.infer<typeof V.PhoneConfirmResponse>;
export type PhoneResendDto = z.infer<typeof V.PhoneResendRequest>;
export type SubmitVerificationDto = z.infer<typeof V.SubmitVerificationRequest>;

// ---- Catalog ----
export type BrandDto = z.infer<typeof V.BrandDto>;
export type ModelDto = z.infer<typeof V.ModelDto>;
export type GenerationDto = z.infer<typeof V.GenerationDto>;
export type TrimDto = z.infer<typeof V.TrimDto>;
export type RegionDto = z.infer<typeof V.RegionDto>;
export type CityDto = z.infer<typeof V.CityDto>;
export type CategoryDto = z.infer<typeof V.CategoryDto>;
export type CategoryNodeDto = z.infer<typeof V.CategoryNode>;
export type CategoryDetailDto = z.infer<typeof V.CategoryDetailDto>;
export type CategoryJsonSchemaDto = z.infer<typeof V.CategoryJsonSchema>;
export type CategoryTreeResponseDto = z.infer<typeof V.CategoryTreeResponse>;
export type CategoryDetailResponseDto = z.infer<typeof V.CategoryDetailResponse>;
export type CategorySchemaResponseDto = z.infer<typeof V.CategorySchemaResponse>;
export type CategoryTreeQueryDto = z.infer<typeof V.CategoryTreeQuery>;
export type SuggestItemDto = z.infer<typeof V.SuggestItem>;
export type BrandPopularDto = z.infer<typeof V.BrandPopularDto>;
export type CityPopularDto = z.infer<typeof V.CityPopularDto>;
export type CategoryCountDto = z.infer<typeof V.CategoryCountDto>;

// ---- Listings ----
export type ListingDto = z.infer<typeof V.ListingDto>;
export type ListingListItem = z.infer<typeof V.ListingListItem>;
export type CreateListingDto = z.infer<typeof V.CreateListingRequest>;
export type UpdateListingDto = z.infer<typeof V.UpdateListingRequest>;
export type ListingPhotoDto = z.infer<typeof V.ListingPhotoDto>;
export type PhotoUploadUrlDto = z.infer<typeof V.PhotoUploadUrlResponse>;
export type ConfirmPhotoDto = z.infer<typeof V.ConfirmPhotoRequest>;
export type ReorderPhotosDto = z.infer<typeof V.ReorderPhotosRequest>;
export type SubmitListingResultDto = z.infer<typeof V.SubmitListingResponse>;
export type PromoteListingDto = z.infer<typeof V.PromoteListingRequest>;
export type PromoteListingResultDto = z.infer<typeof V.PromoteListingResponse>;
export type ListingPriceHistoryItemDto = z.infer<typeof V.ListingPriceHistoryItem>;

// ---- Search ----
export type ListingFilters = z.infer<typeof V.ListingFilters>;
export type SavedSearchDto = z.infer<typeof V.SavedSearchDto>;
export type CreateSavedSearchDto = z.infer<typeof V.CreateSavedSearchRequest>;

// ---- Chat ----
export type ConversationDto = z.infer<typeof V.ConversationDto>;
export type MessageDto = z.infer<typeof V.MessageDto>;
export type SendMessageDto = z.infer<typeof V.SendMessageRequest>;
export type StartConversationDto = z.infer<typeof V.StartConversationRequest>;
export type StartConversationResultDto = z.infer<typeof V.StartConversationResponse>;

// ---- Reviews / Reports / Favorites ----
export type ReviewDto = z.infer<typeof V.ReviewDto>;
export type CreateReviewDto = z.infer<typeof V.CreateReviewRequest>;
export type ReplyToReviewDto = z.infer<typeof V.ReplyToReviewRequest>;
// [track-I]
export type SellerBadgeDto = z.infer<typeof V.SellerBadgeDto>;
export type SellerBadgeKindDto = z.infer<typeof V.SellerBadgeKind>;
export type RatingSummaryDto = z.infer<typeof V.RatingSummaryDto>;
export type UserTrustDto = z.infer<typeof V.UserTrustDto>;
export type UserPublicWithTrustDto = z.infer<typeof V.UserPublicWithTrust>;
export type ReportDto = z.infer<typeof V.ReportDto>;
export type CreateReportDto = z.infer<typeof V.CreateReportRequest>;
export type ResolveReportDto = z.infer<typeof V.ResolveReportRequest>;
export type FavoriteToggleDto = z.infer<typeof V.FavoriteToggleResponse>;

// ---- Admin / Moderation ----
export type ModerationConfigDto = z.infer<typeof V.ModerationConfigDto>;
export type UpdateModerationConfigDto = z.infer<typeof V.UpdateModerationConfigRequest>;
export type ModerationQueueItemDto = z.infer<typeof V.ModerationQueueItem>;
export type ModerationQueueQueryDto = z.infer<typeof V.ModerationQueueQuery>;
export type BanUserDto = z.infer<typeof V.BanUserRequest>;
export type AdminUserListItemDto = z.infer<typeof V.AdminUserListItem>;
export type ChangeUserRoleDto = z.infer<typeof V.ChangeUserRoleRequest>;
export type AuditLogItemDto = z.infer<typeof V.AuditLogItem>;

// ---- Admin: Catalog & Geo CRUD (B4-stub contracts) ----
export type CreateBrandDto = z.infer<typeof V.CreateBrandRequest>;
export type UpdateBrandDto = z.infer<typeof V.UpdateBrandRequest>;
export type CreateModelDto = z.infer<typeof V.CreateModelRequest>;
export type UpdateModelDto = z.infer<typeof V.UpdateModelRequest>;
export type CreateGenerationDto = z.infer<typeof V.CreateGenerationRequest>;
export type UpdateGenerationDto = z.infer<typeof V.UpdateGenerationRequest>;
export type CreateRegionDto = z.infer<typeof V.CreateRegionRequest>;
export type UpdateRegionDto = z.infer<typeof V.UpdateRegionRequest>;
export type CreateCityDto = z.infer<typeof V.CreateCityRequest>;
export type UpdateCityDto = z.infer<typeof V.UpdateCityRequest>;

// ---- Billing ----
export type TariffDto = z.infer<typeof V.TariffDto>;
export type CreateOrderDto = z.infer<typeof V.CreateOrderRequest>;
export type CreateOrderResultDto = z.infer<typeof V.CreateOrderResponse>;
export type OrderDto = z.infer<typeof V.OrderDto>;
export type YookassaWebhookDto = z.infer<typeof V.YookassaWebhookRequest>;

// ---- Background queues ----
export * from "./queues.js";

// ---- VIN ----
export type VinDecodeResponseDto = z.infer<typeof V.VinDecodeResponse>;
export type VinManufacturerInfo = z.infer<typeof V.VinManufacturerDto>;
export type VinEngineInfo = z.infer<typeof V.VinEngineDto>;
export type VinEnrichmentSource = z.infer<typeof V.VinEnrichmentSource>;

// ---- VIN Report (ФНП/ФССП) ----
export type VinReportPledgeDto = z.infer<typeof V.VinReportPledge>;
export type VinReportResponseDto = z.infer<typeof V.VinReportResponse>;
export type VinReportSourcesDto = z.infer<typeof V.VinReportSources>;
export type VinReportFnpStatus = z.infer<typeof V.VinReportFnpStatus>;
export type VinReportFsspStatus = z.infer<typeof V.VinReportFsspStatus>;

// ---- GIBDD (free deep-links) ----
export type GibddCheckIdDto = z.infer<typeof V.GibddCheckId>;
export type GibddCheckLinkDto = z.infer<typeof V.GibddCheckLink>;
export type GibddLinksResponseDto = z.infer<typeof V.GibddLinksResponse>;

// ---- Vehicle aggregated report (O6) ----
export type VehicleReportResponseDto = z.infer<typeof V.VehicleReportResponse>;
export type VehicleReportSourcesStatusDto = z.infer<typeof V.VehicleReportSourcesStatus>;
export type VehicleReportVinStatus = z.infer<typeof V.VehicleReportVinStatus>;
export type VehicleReportGibddStatus = z.infer<typeof V.VehicleReportGibddStatus>;

// ---- Recently viewed (Q2) ----
export type RecentlyViewedAddDto = z.infer<typeof V.RecentlyViewedAddRequest>;
export type RecentlyViewedSyncItemDto = z.infer<typeof V.RecentlyViewedSyncItem>;
export type RecentlyViewedSyncDto = z.infer<typeof V.RecentlyViewedSyncRequest>;
export type RecentlyViewedSyncResultDto = z.infer<typeof V.RecentlyViewedSyncResponse>;
export type RecentlyViewedItemDto = z.infer<typeof V.RecentlyViewedItem>;
export type RecentlyViewedListQueryDto = z.infer<typeof V.RecentlyViewedListQuery>;
export type RecentlyViewedListResponseDto = z.infer<typeof V.RecentlyViewedListResponse>;

// ---- [track-W11] Parts foundation ----
export type ListingKind = z.infer<typeof V.ListingKind>;
export type PartCondition = z.infer<typeof V.PartCondition>;
export type PartOriginality = z.infer<typeof V.PartOriginality>;
export type DealerType = z.infer<typeof V.DealerType>;
export type WheelTireSeason = z.infer<typeof V.WheelTireSeason>;
export type PartCompatibility = z.infer<typeof V.PartCompatibility>;
export type PartAttributes = z.infer<typeof V.PartAttributes>;
export type WheelTireAttributes = z.infer<typeof V.wheelTireSchema>;
export type PartListingCreateDto = z.infer<typeof V.partListingCreateSchema>;
export type PartAttributeField = z.infer<typeof V.PartAttributeFieldSchema>;
export type PartAttributesCategorySchema = z.infer<typeof V.PartAttributesCategorySchema>;

// ListingDto + опциональные поля запчасти (для апи-консьюмеров).
export type ListingWithPartFields = ListingDto & {
  kind?: ListingKind;
  partCondition?: PartCondition | null;
  partOriginality?: PartOriginality | null;
  partNumber?: string | null;
  partBrand?: string | null;
  partCategorySlug?: string | null;
  compatibleVehicles?: PartCompatibility[];
};
