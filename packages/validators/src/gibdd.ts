import { z } from "zod";

import "./common.js";
import { Vin } from "./vin.js";

export const GIBDD_CHECK_AUTO_URL = "https://xn--90adear.xn--p1ai/check/auto";

export const GibddCheckId = z
  .enum(["history", "accidents", "wanted", "restrictions"])
  .openapi("GibddCheckId");

export const GibddCheckLink = z
  .object({
    id: GibddCheckId,
    title: z.string(),
    description: z.string(),
    deepLink: z.string().url(),
    requiresUserCaptcha: z.literal(true),
  })
  .openapi("GibddCheckLink");

export const GibddLinksMeta = z
  .object({
    source: z.literal("гибдд.рф (official public service)"),
    free: z.literal(true),
    ourCost: z.literal(0),
  })
  .openapi("GibddLinksMeta");

export const GibddLinksResponse = z
  .object({
    vin: Vin,
    checks: z.array(GibddCheckLink).length(4),
    meta: GibddLinksMeta,
  })
  .openapi("GibddLinksResponse");
