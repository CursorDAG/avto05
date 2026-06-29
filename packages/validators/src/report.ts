import { z } from "zod";

import "./common.js";
import { DateTime } from "./common.js";
import { PlateRu } from "./plate.js";
import { Vin } from "./vin.js";

export const VinReportFnpStatus = z
  .enum(["ok", "unavailable", "error"])
  .openapi("VinReportFnpStatus");

export const VinReportFsspStatus = z.enum(["pending"]).openapi("VinReportFsspStatus");

export const VinReportPledge = z
  .object({
    pledgeId: z.string(),
    pledgor: z.string(),
    pledgee: z.string(),
    notary: z.string(),
    dateRegistered: z.string(),
    dateUpdated: z.string().optional(),
  })
  .openapi("VinReportPledge");

export const VinReportQuery = z
  .object({
    vin: Vin.optional(),
    plate: PlateRu.optional(),
  })
  .openapi("VinReportQuery");

export const VinReportSources = z
  .object({
    fnp: VinReportFnpStatus,
    fssp: VinReportFsspStatus,
  })
  .openapi("VinReportSources");

export const VinReportResponse = z
  .object({
    query: VinReportQuery,
    pledges: z.array(VinReportPledge),
    executions: z.array(z.unknown()).length(0),
    cached: z.boolean(),
    fetchedAt: DateTime,
    sources: VinReportSources,
  })
  .openapi("VinReportResponse");
