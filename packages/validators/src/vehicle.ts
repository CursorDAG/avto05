import { z } from "zod";

import "./common.js";
import { DateTime } from "./common.js";
import { GibddCheckLink } from "./gibdd.js";
import { VinReportFnpStatus, VinReportFsspStatus, VinReportPledge } from "./report.js";
import { Vin, VinDecodeResponse } from "./vin.js";

export const VehicleReportVinStatus = z
  .enum(["ok", "unavailable"])
  .openapi("VehicleReportVinStatus");

export const VehicleReportGibddStatus = z.enum(["ok"]).openapi("VehicleReportGibddStatus");

export const VehicleReportSourcesStatus = z
  .object({
    vin: VehicleReportVinStatus,
    fnp: VinReportFnpStatus,
    fssp: VinReportFsspStatus,
    gibdd: VehicleReportGibddStatus,
  })
  .openapi("VehicleReportSourcesStatus");

export const VehicleReportResponse = z
  .object({
    vin: Vin,
    vehicle: VinDecodeResponse.nullable(),
    pledges: z.array(VinReportPledge),
    executions: z.array(z.unknown()).length(0),
    externalChecks: z.array(GibddCheckLink),
    sources: VehicleReportSourcesStatus,
    cached: z.boolean(),
    fetchedAt: DateTime,
  })
  .openapi("VehicleReportResponse");
