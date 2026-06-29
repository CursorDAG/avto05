import { z } from "zod";
import "./common.js";
import { Vin } from "./vin.js";

export const VIN_OCR_ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const VinOcrCandidate = z
  .object({
    vin: Vin,
    confidence: z.number().min(0).max(1),
    valid: z.boolean(),
  })
  .openapi("VinOcrCandidate");

export const VinOcrRecognizeResponse = z
  .object({
    candidates: z.array(VinOcrCandidate),
    cached: z.boolean(),
  })
  .openapi("VinOcrRecognizeResponse");

export type VinOcrCandidateDto = z.infer<typeof VinOcrCandidate>;
export type VinOcrRecognizeResponseDto = z.infer<typeof VinOcrRecognizeResponse>;
