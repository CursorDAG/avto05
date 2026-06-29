// [track-K] Anti-fraud validators
import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { DateTime, Id, PageOf, PaginationQuery } from "./common.js";

extendZodWithOpenApi(z);

export const BlacklistType = z.enum(["PHONE", "EMAIL", "IP"]);
export type BlacklistType = z.infer<typeof BlacklistType>;

export const FraudReportType = z.enum([
  "PHOTO_DUPLICATE",
  "TEXT_DUPLICATE",
  "MULTI_ACCOUNT",
  "BLACKLIST_HIT",
  "HIGH_SCORE",
]);
export type FraudReportType = z.infer<typeof FraudReportType>;

export const FraudReportSeverity = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export type FraudReportSeverity = z.infer<typeof FraudReportSeverity>;

export const FraudReportStatus = z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]);
export type FraudReportStatus = z.infer<typeof FraudReportStatus>;

export const BlacklistEntryDto = z
  .object({
    id: Id,
    type: BlacklistType,
    value: z.string(),
    reason: z.string(),
    addedById: Id,
    createdAt: DateTime,
    expiresAt: DateTime.nullable(),
  })
  .openapi("BlacklistEntryDto");
export type BlacklistEntryDto = z.infer<typeof BlacklistEntryDto>;

export const CreateBlacklistEntryRequest = z
  .object({
    type: BlacklistType,
    value: z.string().min(1).max(254),
    reason: z.string().min(1).max(512),
    expiresAt: DateTime.optional(),
  })
  .openapi("CreateBlacklistEntryRequest");
export type CreateBlacklistEntryRequest = z.infer<typeof CreateBlacklistEntryRequest>;

export const ListBlacklistQuery = PaginationQuery.extend({
  type: BlacklistType.optional(),
  search: z.string().min(1).max(254).optional(),
}).openapi("ListBlacklistQuery");
export type ListBlacklistQuery = z.infer<typeof ListBlacklistQuery>;

export const BlacklistListResponse = PageOf(BlacklistEntryDto).openapi(
  "BlacklistListResponse",
);
export type BlacklistListResponse = z.infer<typeof BlacklistListResponse>;

export const FraudReportDto = z
  .object({
    id: Id,
    type: FraudReportType,
    severity: FraudReportSeverity,
    payload: z.record(z.unknown()),
    listingId: Id.nullable(),
    userId: Id.nullable(),
    status: FraudReportStatus,
    createdAt: DateTime,
    resolvedAt: DateTime.nullable(),
  })
  .openapi("FraudReportDto");
export type FraudReportDto = z.infer<typeof FraudReportDto>;

export const ListFraudReportsQuery = PaginationQuery.extend({
  status: FraudReportStatus.optional(),
  type: FraudReportType.optional(),
}).openapi("ListFraudReportsQuery");
export type ListFraudReportsQuery = z.infer<typeof ListFraudReportsQuery>;

export const FraudReportListResponse = PageOf(FraudReportDto).openapi(
  "FraudReportListResponse",
);
export type FraudReportListResponse = z.infer<typeof FraudReportListResponse>;

export const ResolveFraudReportRequest = z
  .object({
    status: z.enum(["RESOLVED", "DISMISSED"]),
    note: z.string().max(2000).optional(),
  })
  .openapi("ResolveFraudReportRequest");
export type ResolveFraudReportRequest = z.infer<typeof ResolveFraudReportRequest>;

export const ListingScoreSignal = z.object({
  code: z.string(),
  weight: z.number().int(),
  detail: z.record(z.unknown()).optional(),
});
export type ListingScoreSignal = z.infer<typeof ListingScoreSignal>;

export const ListingScoreDto = z
  .object({
    listingId: Id,
    score: z.number().int().min(0).max(100),
    signals: z.array(ListingScoreSignal),
    updatedAt: DateTime,
  })
  .openapi("ListingScoreDto");
export type ListingScoreDto = z.infer<typeof ListingScoreDto>;

// Канонические имена очередей трека K. БЕЗ двоеточий (см. AGENT_GUIDE 17a /
// HANDOVER-track-J: BullMQ запрещает ":" в jobId; для согласованности и в
// именах queue используем дефисы).
export const ANTIFRAUD_QUEUES = {
  phash: "antifraud-phash",
  text: "antifraud-text",
  scoring: "antifraud-scoring",
} as const;
export type AntifraudQueueName = (typeof ANTIFRAUD_QUEUES)[keyof typeof ANTIFRAUD_QUEUES];

export const AntifraudPhashJob = z.object({
  photoId: Id,
  listingId: Id,
});
export type AntifraudPhashJob = z.infer<typeof AntifraudPhashJob>;

export const AntifraudTextJob = z.object({
  listingId: Id,
});
export type AntifraudTextJob = z.infer<typeof AntifraudTextJob>;

export const AntifraudScoringJob = z.object({
  listingId: Id,
  authorId: Id,
  ip: z.string().optional(),
  fingerprint: z.string().optional(),
});
export type AntifraudScoringJob = z.infer<typeof AntifraudScoringJob>;
