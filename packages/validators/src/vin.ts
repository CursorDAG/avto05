import { z } from "zod";
import "./common.js";

// ISO 3779: 17 символов, допустимы A-H, J-N, P, R-Z, 0-9 (без I, O, Q).
export const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;

export const Vin = z
  .string()
  .trim()
  .toUpperCase()
  .regex(VIN_REGEX, "VIN должен содержать 17 символов (A-HJ-NPR-Z0-9, без I/O/Q)")
  .openapi({
    description: "Идентификационный номер транспортного средства (ISO 3779).",
    example: "WBADT43452G296403",
  });

export const VinParam = z.object({ vin: Vin }).openapi("VinParam");

export const VinEnrichmentSource = z
  .enum(["wmi", "nhtsa", "both"])
  .openapi("VinEnrichmentSource");

export const VinManufacturerDto = z
  .object({
    name: z.string(),
    country: z.string(),
    source: VinEnrichmentSource,
  })
  .openapi("VinManufacturerDto");

export const VinEngineDto = z
  .object({
    cylinders: z.number().int().positive().optional(),
    fuelType: z.string().optional(),
  })
  .openapi("VinEngineDto");

export const VinDecodeResponse = z
  .object({
    vin: Vin,
    manufacturer: VinManufacturerDto,
    model: z.string().optional(),
    year: z.number().int().min(1900).max(2100).optional(),
    engine: VinEngineDto.optional(),
    enrichmentSource: VinEnrichmentSource,
  })
  .openapi("VinDecodeResponse");
