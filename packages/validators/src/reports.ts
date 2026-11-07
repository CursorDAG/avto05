import { z } from "zod";
import { DateTime, Id, PageOf } from "./common.js";
import { ReportStatus } from "./enums.js";

export const ReportTargetType = z.enum(["LISTING", "USER", "MESSAGE", "REVIEW"]);
export type ReportTargetType = z.infer<typeof ReportTargetType>;

export const CreateReportRequest = z
  .object({
    targetType: ReportTargetType,
    targetId: Id,
    reason: z.string().min(1).max(64),
    comment: z.string().max(2000).optional(),
  })
  .openapi("CreateReportRequest");

export const ReportDto = z
  .object({
    id: Id,
    reporterId: Id,
    targetType: ReportTargetType,
    targetId: Id,
    reason: z.string(),
    comment: z.string().nullable(),
    status: ReportStatus,
    resolverId: Id.nullable(),
    resolution: z.string().nullable(),
    createdAt: DateTime,
    resolvedAt: DateTime.nullable(),
  })
  .openapi("ReportDto");

export const ReportListResponse = PageOf(ReportDto).openapi("ReportListResponse");

export const AdminReportListQuery = z
  .object({
    status: ReportStatus.optional(),
    targetType: ReportTargetType.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .openapi("AdminReportListQuery");

export const ResolveReportRequest = z
  .object({
    resolution: z.string().min(1).max(512),
    action: z.enum(["NONE", "WARN", "HIDE_LISTING", "BAN_USER"]).optional(),
  })
  .openapi("ResolveReportRequest");
