import { z } from "zod";
import { UserPublic } from "./auth.js";
import { Cursor, DateTime, Id, PageOf } from "./common.js";
import { ReviewStatus, ReviewType } from "./enums.js";

export const ReviewDto = z
  .object({
    id: Id,
    authorId: Id,
    authorName: z.string(),
    authorAvatarUrl: z.string().url().nullable(),
    targetUserId: Id,
    conversationId: Id.nullable(),
    rating: z.number().int().min(1).max(5),
    text: z.string(),
    type: ReviewType,
    status: ReviewStatus,
    reply: z.string().nullable(),
    repliedAt: DateTime.nullable(),
    createdAt: DateTime,
  })
  .openapi("ReviewDto");

export const CreateReviewRequest = z
  .object({
    rating: z.number().int().min(1).max(5),
    text: z.string().min(10).max(2000),
    conversationId: Id.optional(),
  })
  .openapi("CreateReviewRequest");

export const ReplyToReviewRequest = z
  .object({
    text: z.string().min(5).max(2000),
  })
  .openapi("ReplyToReviewRequest");

export const ReviewListQuery = z
  .object({
    cursor: Cursor,
    limit: z.coerce.number().int().min(1).max(100).default(20),
    type: ReviewType.optional(),
    status: ReviewStatus.optional(),
  })
  .openapi("ReviewListQuery");

export const ReviewListResponse = PageOf(ReviewDto).openapi("ReviewListResponse");

export const ModReviewListQuery = z
  .object({
    cursor: Cursor,
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: ReviewStatus.default("PENDING"),
  })
  .openapi("ModReviewListQuery");

export const ModerateReviewRequest = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().max(512).optional(),
  })
  .openapi("ModerateReviewRequest");

export const RejectReviewRequest = z
  .object({
    reason: z.string().min(1).max(512),
  })
  .openapi("RejectReviewRequest");

export const SellerBadgeKind = z
  .enum(["VERIFIED", "DEALER", "TENURE"])
  .openapi("SellerBadgeKind");

export const SellerBadgeDto = z
  .object({
    kind: SellerBadgeKind,
    label: z.string(),
    detail: z.string().optional(),
    since: DateTime.optional(),
    years: z.number().int().nonnegative().optional(),
  })
  .openapi("SellerBadgeDto");

export const RatingSummaryDto = z
  .object({
    average: z.number().min(0).max(5),
    count: z.number().int().nonnegative(),
    distribution: z.record(z.string(), z.number().int().nonnegative()),
  })
  .openapi("RatingSummaryDto");

export const UserTrustDto = z
  .object({
    badges: z.array(SellerBadgeDto),
    ratingSummary: RatingSummaryDto,
  })
  .openapi("UserTrustDto");

export const UserPublicWithTrust = UserPublic.extend({
  badges: z.array(SellerBadgeDto),
  ratingSummary: RatingSummaryDto,
  // [track-W14] Активный DealerProfile.type, либо null если пользователь
  // не дилер / профиль не ACTIVE. Аддитивное поле, опциональное чтение клиентом.
  dealerType: z
    .enum(["DEALERSHIP", "DISMANTLING", "PARTS_SHOP", "SERVICE_STATION"])
    .nullable()
    .optional(),
}).openapi("UserPublicWithTrust");
