// Сборка OpenAPI 3.1 документа. Регистрируем все схемы через
// @asteasolutions/zod-to-openapi и описываем пути из docs/API.md.
//
// Документ потребляется apps/mock-api (Swagger UI + генерация моков) и в будущем
// — apps/api (NestJS) после внедрения nestjs-zod.
//
// Минимизировано умышленно: каждый путь — короткое описание, request/response
// биндятся на одну Zod-схему. Подробные ошибки пробрасываются через ProblemJson.

import { z } from "zod";
import {
  OpenApiGeneratorV31,
  OpenAPIRegistry,
  extendZodWithOpenApi,
  type RouteConfig,
} from "@asteasolutions/zod-to-openapi";

import { Empty, Id, IdResponse, Ok, PaginationQuery, ProblemJson } from "./common.js";

import {
  AuthMeResponse,
  CaptchaChallengeResponse,
  CaptchaVerifyRequest,
  CaptchaVerifyResponse,
  EmailResendRequest,
  EmailVerifyRequest,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  PasswordChangeRequest,
  PasswordForgotRequest,
  PasswordResetRequest,
  RefreshRequest,
  RefreshResponse,
  RegisterRequest,
  RegisterResponse,
} from "./auth.js";

import {
  PhoneConfirmRequest,
  PhoneConfirmResponse,
  PhoneResendRequest,
  PhoneResendResponse,
  PhoneStartRequest,
  PhoneStartResponse,
  SubmitVerificationRequest,
} from "./verification.js";

import {
  AvatarUploadUrlResponse,
  ChangeEmailRequest,
  ConfirmAvatarRequest,
  ConfirmAvatarResponse,
  ConfirmEmailChangeRequest,
  DeviceDto,
  NotificationListResponse,
  NotificationPreferenceDto,
  PrivateUserDto,
  PublicUserDto,
  RegisterDeviceRequest,
  UpdateMeRequest,
  UpdateNotificationPreferenceRequest,
  VerifiedPhonesResponse,
} from "./users.js";

import {
  BrandDto,
  BrandsPopularQuery,
  BrandsPopularResponse,
  BrandsResponse,
  CategoriesResponse,
  CitiesResponse,
  CityDto,
  GenerationDto,
  GenerationsResponse,
  ModelDto,
  ModelsResponse,
  RegionDto,
  RegionsResponse,
  SuggestQuery,
  SuggestResponse,
  TrimsResponse,
} from "./catalog.js";

import {
  CategoryDetailResponse,
  CategorySchemaResponse,
  CategorySlugParam,
  CategoryTreeQuery,
  CategoryTreeResponse,
} from "./category.js";

import {
  ConfirmPhotoRequest,
  CreateListingRequest,
  ListingDto,
  ListingListResponse,
  ListingPriceHistoryResponse,
  PhotoUploadUrlRequest,
  PhotoUploadUrlResponse,
  PromoteListingRequest,
  PromoteListingResponse,
  ReorderPhotosRequest,
  SubmitListingResponse,
  UpdateListingRequest,
} from "./listings.js";

import {
  CreateSavedSearchRequest,
  ListingFilters,
  SavedSearchDto,
  SavedSearchListResponse,
} from "./search.js";

import {
  ConversationDto,
  ConversationListResponse,
  MessageListResponse,
  ReadConversationResponse,
  SendMessageRequest,
  StartConversationRequest,
  StartConversationResponse,
} from "./chat.js";

import { FavoriteListResponse, FavoriteToggleResponse } from "./favorites.js";
import {
  CreateReviewRequest,
  ModerateReviewRequest,
  ReplyToReviewRequest,
  ReviewDto,
  ReviewListResponse,
} from "./reviews.js";
import { CreateReportRequest, ReportListResponse, ResolveReportRequest } from "./reports.js";

import {
  AdminUserListResponse,
  AuditLogResponse,
  BanUserRequest,
  ChangeUserRoleRequest,
  CreateBrandRequest,
  CreateCityRequest,
  CreateGenerationRequest,
  CreateModelRequest,
  CreateRegionRequest,
  ModerationConfigDto,
  ModerationDecisionRequest,
  ModerationQueueQuery,
  ModerationQueueResponse,
  ModerationRejectRequest,
  RegionIsoParam,
  UpdateBrandRequest,
  UpdateCityRequest,
  UpdateGenerationRequest,
  UpdateModelRequest,
  UpdateModerationConfigRequest,
  UpdateRegionRequest,
} from "./admin.js";

import {
  CreateOrderRequest,
  CreateOrderResponse,
  OrderDto,
  OrderListResponse,
  TariffsResponse,
  YookassaWebhookRequest,
} from "./billing.js";

extendZodWithOpenApi(z);

const PathParamId = z.object({ id: Id }).openapi({ param: { name: "id", in: "path" } });

type Method = "get" | "post" | "patch" | "delete" | "put";

interface RouteSpec {
  method: Method;
  path: string;
  tag: string;
  summary: string;
  request?: {
    params?: z.AnyZodObject;
    query?: z.AnyZodObject;
    body?: z.ZodTypeAny;
  };
  response: z.ZodTypeAny;
  status?: number;
  auth?: boolean;
}

export const ROUTES: RouteSpec[] = [
  // ---- Auth ----
  {
    method: "get",
    path: "/auth/captcha",
    tag: "auth",
    summary: "Новый челлендж слайдер-капчи (картинки рендерит сервер)",
    response: CaptchaChallengeResponse,
  },
  {
    method: "post",
    path: "/auth/captcha/verify",
    tag: "auth",
    summary: "Проверка позиции кусочка → одноразовый captchaToken",
    request: { body: CaptchaVerifyRequest },
    response: CaptchaVerifyResponse,
  },
  {
    method: "post",
    path: "/auth/register",
    tag: "auth",
    summary: "Регистрация по email/паролю",
    request: { body: RegisterRequest },
    response: RegisterResponse,
    status: 201,
  },
  {
    method: "post",
    path: "/auth/login",
    tag: "auth",
    summary: "Логин",
    request: { body: LoginRequest },
    response: LoginResponse,
  },
  {
    method: "post",
    path: "/auth/refresh",
    tag: "auth",
    summary: "Ротация refresh-токена",
    request: { body: RefreshRequest },
    response: RefreshResponse,
  },
  {
    method: "post",
    path: "/auth/logout",
    tag: "auth",
    summary: "Logout",
    request: { body: LogoutRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/auth/email/verify",
    tag: "auth",
    summary: "Подтверждение email",
    request: { body: EmailVerifyRequest },
    response: Ok,
  },
  {
    method: "post",
    path: "/auth/email/resend",
    tag: "auth",
    summary: "Повторная отправка подтверждения",
    request: { body: EmailResendRequest },
    response: Ok,
  },
  {
    method: "post",
    path: "/auth/password/forgot",
    tag: "auth",
    summary: "Запрос сброса пароля",
    request: { body: PasswordForgotRequest },
    response: Ok,
  },
  {
    method: "post",
    path: "/auth/password/reset",
    tag: "auth",
    summary: "Сброс пароля",
    request: { body: PasswordResetRequest },
    response: Ok,
  },
  {
    method: "post",
    path: "/auth/password/change",
    tag: "auth",
    summary: "Смена пароля",
    request: { body: PasswordChangeRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "get",
    path: "/auth/me",
    tag: "auth",
    summary: "Текущий пользователь",
    response: AuthMeResponse,
    auth: true,
  },

  // ---- Verification ----
  {
    method: "post",
    path: "/verification/phone/start",
    tag: "verification",
    summary: "Запросить код в WhatsApp",
    request: { body: PhoneStartRequest },
    response: PhoneStartResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/verification/phone/confirm",
    tag: "verification",
    summary: "Подтвердить код",
    request: { body: PhoneConfirmRequest },
    response: PhoneConfirmResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/verification/phone/resend",
    tag: "verification",
    summary: "Переотправить код",
    request: { body: PhoneResendRequest },
    response: PhoneResendResponse,
    auth: true,
  },
  {
    method: "get",
    path: "/me/verified-phones",
    tag: "users",
    summary: "Список верифицированных телефонов",
    response: VerifiedPhonesResponse,
    auth: true,
  },
  {
    method: "delete",
    path: "/me/verified-phones/{id}",
    tag: "users",
    summary: "Удалить верифицированный телефон",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },

  // ---- Users / Profile ----
  {
    method: "get",
    path: "/me",
    tag: "users",
    summary: "Профиль",
    response: PrivateUserDto,
    auth: true,
  },
  {
    method: "patch",
    path: "/me",
    tag: "users",
    summary: "Обновить профиль",
    request: { body: UpdateMeRequest },
    response: PrivateUserDto,
    auth: true,
  },
  {
    method: "post",
    path: "/me/email/change",
    tag: "users",
    summary: "Сменить email — шаг 1: запросить подтверждение на новый адрес",
    request: { body: ChangeEmailRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/me/email/confirm",
    tag: "users",
    summary: "Сменить email — шаг 2: подтвердить токеном из письма",
    request: { body: ConfirmEmailChangeRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/me/avatar/upload-url",
    tag: "users",
    summary: "Получить pre-signed URL для аватара",
    response: AvatarUploadUrlResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/me/avatar/confirm",
    tag: "users",
    summary: "Подтвердить загрузку аватара (HEAD + UPDATE)",
    request: { body: ConfirmAvatarRequest },
    response: ConfirmAvatarResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/me/verification",
    tag: "users",
    summary: "Подать документы на верификацию",
    request: { body: SubmitVerificationRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "get",
    path: "/me/listings",
    tag: "users",
    summary: "Мои объявления",
    request: { query: PaginationQuery },
    response: ListingListResponse,
    auth: true,
  },
  {
    method: "get",
    path: "/me/notifications",
    tag: "users",
    summary: "Мои уведомления",
    request: { query: PaginationQuery },
    response: NotificationListResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/me/notifications/read-all",
    tag: "users",
    summary: "Отметить все прочитанными",
    response: Ok,
    auth: true,
  },
  {
    method: "get",
    path: "/me/notification-preferences",
    tag: "users",
    summary: "Настройки уведомлений",
    response: NotificationPreferenceDto,
    auth: true,
  },
  {
    method: "patch",
    path: "/me/notification-preferences",
    tag: "users",
    summary: "Обновить настройки уведомлений",
    request: { body: UpdateNotificationPreferenceRequest },
    response: NotificationPreferenceDto,
    auth: true,
  },
  {
    method: "post",
    path: "/me/devices",
    tag: "users",
    summary: "Зарегистрировать push-токен",
    request: { body: RegisterDeviceRequest },
    response: DeviceDto,
    auth: true,
  },
  {
    method: "delete",
    path: "/me/devices/{id}",
    tag: "users",
    summary: "Удалить устройство",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },
  {
    method: "get",
    path: "/users/{id}",
    tag: "users",
    summary: "Публичный профиль",
    request: { params: PathParamId },
    response: PublicUserDto,
  },
  {
    method: "get",
    path: "/users/{id}/listings",
    tag: "users",
    summary: "Публичные объявления пользователя",
    request: { params: PathParamId, query: PaginationQuery },
    response: ListingListResponse,
  },
  {
    method: "get",
    path: "/users/{id}/reviews",
    tag: "users",
    summary: "Отзывы о пользователе",
    request: { params: PathParamId, query: PaginationQuery },
    response: ReviewListResponse,
  },
  {
    method: "post",
    path: "/users/{id}/reviews",
    tag: "users",
    summary: "Оставить отзыв",
    request: { params: PathParamId, body: CreateReviewRequest },
    response: ReviewDto,
    status: 201,
    auth: true,
  },
  {
    method: "post",
    path: "/reviews/{id}/reply",
    tag: "users",
    summary: "Ответ продавца на отзыв",
    request: { params: PathParamId, body: ReplyToReviewRequest },
    response: ReviewDto,
    auth: true,
  },

  // ---- Catalog ----
  {
    method: "get",
    path: "/catalog/brands",
    tag: "catalog",
    summary: "Бренды",
    response: BrandsResponse,
  },
  {
    method: "get",
    path: "/catalog/brands/popular",
    tag: "catalog",
    summary: "Популярные бренды",
    request: { query: BrandsPopularQuery },
    response: BrandsPopularResponse,
  },
  {
    method: "get",
    path: "/catalog/brands/{id}/models",
    tag: "catalog",
    summary: "Модели бренда",
    request: { params: PathParamId },
    response: ModelsResponse,
  },
  {
    method: "get",
    path: "/catalog/models/{id}/generations",
    tag: "catalog",
    summary: "Поколения",
    request: { params: PathParamId },
    response: GenerationsResponse,
  },
  {
    method: "get",
    path: "/catalog/models/{id}/trims",
    tag: "catalog",
    summary: "Комплектации модели (двигатели)",
    request: { params: PathParamId },
    response: TrimsResponse,
  },
  {
    method: "get",
    path: "/catalog/regions",
    tag: "catalog",
    summary: "Регионы",
    response: RegionsResponse,
  },
  {
    method: "get",
    path: "/catalog/regions/{id}/cities",
    tag: "catalog",
    summary: "Города региона",
    request: { params: PathParamId },
    response: CitiesResponse,
  },
  {
    method: "get",
    path: "/catalog/categories",
    tag: "catalog",
    summary: "Категории",
    response: CategoriesResponse,
  },

  // ---- Categories (track-P foundation) ----
  {
    method: "get",
    path: "/categories",
    tag: "categories",
    summary: "Дерево категорий",
    request: { query: CategoryTreeQuery },
    response: CategoryTreeResponse,
  },
  {
    method: "get",
    path: "/categories/{slug}",
    tag: "categories",
    summary: "Категория по slug",
    request: { params: CategorySlugParam },
    response: CategoryDetailResponse,
  },
  {
    method: "get",
    path: "/categories/{slug}/schema",
    tag: "categories",
    summary: "JSON Schema атрибутов категории",
    request: { params: CategorySlugParam },
    response: CategorySchemaResponse,
  },

  // ---- Search ----
  {
    method: "get",
    path: "/search/suggest",
    tag: "search",
    summary: "Автокомплит",
    request: { query: SuggestQuery },
    response: SuggestResponse,
  },
  {
    method: "get",
    path: "/search/saved",
    tag: "search",
    summary: "Сохранённые поиски",
    response: SavedSearchListResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/search/saved",
    tag: "search",
    summary: "Сохранить поиск",
    request: { body: CreateSavedSearchRequest },
    response: SavedSearchDto,
    status: 201,
    auth: true,
  },
  {
    method: "delete",
    path: "/search/saved/{id}",
    tag: "search",
    summary: "Удалить сохранённый поиск",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },

  // ---- Listings ----
  {
    method: "get",
    path: "/listings",
    tag: "listings",
    summary: "Поиск + фильтры",
    request: { query: ListingFilters },
    response: ListingListResponse,
  },
  {
    method: "get",
    path: "/listings/{id}",
    tag: "listings",
    summary: "Карточка объявления",
    request: { params: PathParamId },
    response: ListingDto,
  },
  {
    method: "post",
    path: "/listings",
    tag: "listings",
    summary: "Создать черновик",
    request: { body: CreateListingRequest },
    response: ListingDto,
    status: 201,
    auth: true,
  },
  {
    method: "patch",
    path: "/listings/{id}",
    tag: "listings",
    summary: "Обновить",
    request: { params: PathParamId, body: UpdateListingRequest },
    response: ListingDto,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/submit",
    tag: "listings",
    summary: "Отправить на модерацию",
    request: { params: PathParamId },
    response: SubmitListingResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/archive",
    tag: "listings",
    summary: "В архив",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/sold",
    tag: "listings",
    summary: "Пометить «Продано»",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },
  {
    method: "delete",
    path: "/listings/{id}",
    tag: "listings",
    summary: "Удалить (soft)",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/photos/upload-url",
    tag: "listings",
    summary: "Pre-signed URL для фото",
    request: { params: PathParamId, body: PhotoUploadUrlRequest },
    response: PhotoUploadUrlResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/photos",
    tag: "listings",
    summary: "Подтвердить загрузку фото",
    request: { params: PathParamId, body: ConfirmPhotoRequest },
    response: IdResponse,
    auth: true,
  },
  {
    method: "delete",
    path: "/listings/{id}/photos/{photoId}",
    tag: "listings",
    summary: "Удалить фото",
    request: {
      params: z.object({ id: Id, photoId: Id }),
    },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/photos/reorder",
    tag: "listings",
    summary: "Переупорядочить фото",
    request: { params: PathParamId, body: ReorderPhotosRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/promote",
    tag: "listings",
    summary: "Платное продвижение",
    request: { params: PathParamId, body: PromoteListingRequest },
    response: PromoteListingResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/listings/{id}/report",
    tag: "listings",
    summary: "Жалоба",
    request: { params: PathParamId, body: CreateReportRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "get",
    path: "/listings/{id}/similar",
    tag: "listings",
    summary: "Похожие",
    request: { params: PathParamId },
    response: ListingListResponse,
  },
  {
    method: "get",
    path: "/listings/{id}/price-history",
    tag: "listings",
    summary: "История цены",
    request: { params: PathParamId },
    response: ListingPriceHistoryResponse,
  },

  // ---- Chat ----
  {
    method: "get",
    path: "/conversations",
    tag: "chat",
    summary: "Диалоги",
    request: { query: PaginationQuery },
    response: ConversationListResponse,
    auth: true,
  },
  {
    method: "get",
    path: "/conversations/{id}",
    tag: "chat",
    summary: "Диалог",
    request: { params: PathParamId },
    response: ConversationDto,
    auth: true,
  },
  {
    method: "get",
    path: "/conversations/{id}/messages",
    tag: "chat",
    summary: "Сообщения",
    request: { params: PathParamId, query: PaginationQuery },
    response: MessageListResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/conversations/{id}/messages",
    tag: "chat",
    summary: "Отправить сообщение",
    request: { params: PathParamId, body: SendMessageRequest },
    response: IdResponse,
    status: 201,
    auth: true,
  },
  {
    method: "post",
    path: "/conversations/{id}/read",
    tag: "chat",
    summary: "Отметить прочитанным",
    request: { params: PathParamId },
    response: ReadConversationResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/conversations/start",
    tag: "chat",
    summary: "Создать или открыть диалог",
    request: { body: StartConversationRequest },
    response: StartConversationResponse,
    auth: true,
  },

  // ---- Favorites ----
  {
    method: "get",
    path: "/me/favorites",
    tag: "favorites",
    summary: "Избранное",
    request: { query: PaginationQuery },
    response: FavoriteListResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/me/favorites/{id}",
    tag: "favorites",
    summary: "Добавить в избранное",
    request: { params: PathParamId },
    response: FavoriteToggleResponse,
    auth: true,
  },
  {
    method: "delete",
    path: "/me/favorites/{id}",
    tag: "favorites",
    summary: "Убрать из избранного",
    request: { params: PathParamId },
    response: FavoriteToggleResponse,
    auth: true,
  },

  // ---- Billing ----
  {
    method: "get",
    path: "/billing/tariffs",
    tag: "billing",
    summary: "Тарифы",
    response: TariffsResponse,
  },
  {
    method: "post",
    path: "/billing/orders",
    tag: "billing",
    summary: "Создать заказ",
    request: { body: CreateOrderRequest },
    response: CreateOrderResponse,
    auth: true,
  },
  {
    method: "get",
    path: "/billing/orders/{id}",
    tag: "billing",
    summary: "Заказ",
    request: { params: PathParamId },
    response: OrderDto,
    auth: true,
  },
  {
    method: "get",
    path: "/me/orders",
    tag: "billing",
    summary: "Мои заказы",
    request: { query: PaginationQuery },
    response: OrderListResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/billing/webhook/yookassa",
    tag: "billing",
    summary: "Webhook ЮKassa (HMAC, server-to-server)",
    request: { body: YookassaWebhookRequest },
    response: Ok,
  },

  // ---- Moderation ----
  {
    method: "get",
    path: "/mod/queue",
    tag: "moderation",
    summary: "Очередь модерации",
    request: { query: ModerationQueueQuery },
    response: ModerationQueueResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/mod/listings/{id}/approve",
    tag: "moderation",
    summary: "Одобрить",
    request: { params: PathParamId, body: ModerationDecisionRequest.optional() },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/mod/listings/{id}/reject",
    tag: "moderation",
    summary: "Отклонить",
    request: { params: PathParamId, body: ModerationRejectRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/mod/listings/{id}/request-edit",
    tag: "moderation",
    summary: "Запросить правки",
    request: { params: PathParamId, body: ModerationRejectRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "get",
    path: "/mod/reports",
    tag: "moderation",
    summary: "Жалобы",
    request: { query: PaginationQuery },
    response: ReportListResponse,
    auth: true,
  },
  {
    method: "post",
    path: "/mod/reports/{id}/resolve",
    tag: "moderation",
    summary: "Разрешить жалобу",
    request: { params: PathParamId, body: ResolveReportRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/mod/reviews/{id}/decision",
    tag: "moderation",
    summary: "Решение по отзыву",
    request: { params: PathParamId, body: ModerateReviewRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/mod/users/{id}/ban",
    tag: "moderation",
    summary: "Бан",
    request: { params: PathParamId, body: BanUserRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/mod/users/{id}/unban",
    tag: "moderation",
    summary: "Разбанить",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },

  // ---- Admin ----
  {
    method: "get",
    path: "/admin/moderation/config",
    tag: "admin",
    summary: "Конфиг модерации",
    response: ModerationConfigDto,
    auth: true,
  },
  {
    method: "patch",
    path: "/admin/moderation/config",
    tag: "admin",
    summary: "Обновить конфиг модерации",
    request: { body: UpdateModerationConfigRequest },
    response: ModerationConfigDto,
    auth: true,
  },
  {
    method: "get",
    path: "/admin/users",
    tag: "admin",
    summary: "Пользователи",
    request: { query: PaginationQuery },
    response: AdminUserListResponse,
    auth: true,
  },
  {
    method: "patch",
    path: "/admin/users/{id}/role",
    tag: "admin",
    summary: "Сменить роль (SUPERADMIN, MFA)",
    request: { params: PathParamId, body: ChangeUserRoleRequest },
    response: Ok,
    auth: true,
  },
  {
    method: "get",
    path: "/admin/audit-log",
    tag: "admin",
    summary: "Аудит-лог",
    request: { query: PaginationQuery },
    response: AuditLogResponse,
    auth: true,
  },

  // ---- Admin: Catalog CRUD (B4-stub, 501 до трека E) ----
  {
    method: "post",
    path: "/admin/catalog/brands",
    tag: "admin-catalog",
    summary: "Создать бренд (501 до трека E)",
    request: { body: CreateBrandRequest },
    response: BrandDto,
    status: 201,
    auth: true,
  },
  {
    method: "patch",
    path: "/admin/catalog/brands/{id}",
    tag: "admin-catalog",
    summary: "Обновить бренд (501 до трека E)",
    request: { params: PathParamId, body: UpdateBrandRequest },
    response: BrandDto,
    auth: true,
  },
  {
    method: "delete",
    path: "/admin/catalog/brands/{id}",
    tag: "admin-catalog",
    summary: "Удалить бренд (501 до трека E)",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/admin/catalog/models",
    tag: "admin-catalog",
    summary: "Создать модель (501 до трека E)",
    request: { body: CreateModelRequest },
    response: ModelDto,
    status: 201,
    auth: true,
  },
  {
    method: "patch",
    path: "/admin/catalog/models/{id}",
    tag: "admin-catalog",
    summary: "Обновить модель (501 до трека E)",
    request: { params: PathParamId, body: UpdateModelRequest },
    response: ModelDto,
    auth: true,
  },
  {
    method: "delete",
    path: "/admin/catalog/models/{id}",
    tag: "admin-catalog",
    summary: "Удалить модель (501 до трека E)",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/admin/catalog/generations",
    tag: "admin-catalog",
    summary: "Создать поколение (501 до трека E)",
    request: { body: CreateGenerationRequest },
    response: GenerationDto,
    status: 201,
    auth: true,
  },
  {
    method: "patch",
    path: "/admin/catalog/generations/{id}",
    tag: "admin-catalog",
    summary: "Обновить поколение (501 до трека E)",
    request: { params: PathParamId, body: UpdateGenerationRequest },
    response: GenerationDto,
    auth: true,
  },
  {
    method: "delete",
    path: "/admin/catalog/generations/{id}",
    tag: "admin-catalog",
    summary: "Удалить поколение (501 до трека E)",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },

  // ---- Admin: Geo CRUD (B4-stub, 501 до трека E) ----
  {
    method: "post",
    path: "/admin/regions",
    tag: "admin-geo",
    summary: "Создать регион (501 до трека E)",
    request: { body: CreateRegionRequest },
    response: RegionDto,
    status: 201,
    auth: true,
  },
  {
    method: "patch",
    path: "/admin/regions/{isoCode}",
    tag: "admin-geo",
    summary: "Обновить регион (501 до трека E)",
    request: { params: RegionIsoParam, body: UpdateRegionRequest },
    response: RegionDto,
    auth: true,
  },
  {
    method: "delete",
    path: "/admin/regions/{isoCode}",
    tag: "admin-geo",
    summary: "Удалить регион (501 до трека E)",
    request: { params: RegionIsoParam },
    response: Ok,
    auth: true,
  },
  {
    method: "post",
    path: "/admin/cities",
    tag: "admin-geo",
    summary: "Создать город (501 до трека E)",
    request: { body: CreateCityRequest },
    response: CityDto,
    status: 201,
    auth: true,
  },
  {
    method: "patch",
    path: "/admin/cities/{id}",
    tag: "admin-geo",
    summary: "Обновить город (501 до трека E)",
    request: { params: PathParamId, body: UpdateCityRequest },
    response: CityDto,
    auth: true,
  },
  {
    method: "delete",
    path: "/admin/cities/{id}",
    tag: "admin-geo",
    summary: "Удалить город (501 до трека E)",
    request: { params: PathParamId },
    response: Ok,
    auth: true,
  },
];

function buildRegistry(): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();
  registry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
  });

  for (const r of ROUTES) {
    const config: RouteConfig = {
      method: r.method,
      path: r.path,
      tags: [r.tag],
      summary: r.summary,
      ...(r.auth ? { security: [{ bearerAuth: [] }] } : {}),
      request: r.request
        ? {
            ...(r.request.params ? { params: r.request.params } : {}),
            ...(r.request.query ? { query: r.request.query } : {}),
            ...(r.request.body
              ? {
                  body: {
                    content: {
                      "application/json": { schema: r.request.body },
                    },
                  },
                }
              : {}),
          }
        : {},
      responses: {
        [r.status ?? 200]: {
          description: r.summary,
          content: { "application/json": { schema: r.response } },
        },
        400: { description: "Validation error", content: { "application/json": { schema: ProblemJson } } },
        401: { description: "Unauthorized", content: { "application/json": { schema: ProblemJson } } },
        404: { description: "Not found", content: { "application/json": { schema: ProblemJson } } },
        422: { description: "Unprocessable", content: { "application/json": { schema: ProblemJson } } },
      },
    };
    registry.registerPath(config);
  }

  // Регистрируем общие компоненты, чтобы они попали в components.schemas.
  registry.register("ProblemJson", ProblemJson);
  registry.register("Empty", Empty);
  registry.register("Ok", Ok);

  return registry;
}

export function openApiDocument(): ReturnType<OpenApiGeneratorV31["generateDocument"]> {
  const registry = buildRegistry();
  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: "3.1.0",
    info: {
      title: "Avto05.ru API",
      version: "1.0.0-draft",
      description:
        "Контракт REST API. Источник правды — Zod-схемы из @avto05/validators. См. docs/API.md.",
    },
    servers: [
      { url: "https://api.avto05.ru/v1", description: "production" },
      { url: "http://localhost:4000/v1", description: "dev (real backend)" },
      { url: "http://localhost:4001/v1", description: "mock-api" },
    ],
  });
}

export type RouteSpecPublic = RouteSpec;
