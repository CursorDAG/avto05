// [track-K] Antifraud worker config — единая ENV-схема для трёх процессоров
// (phash / text / scoring). Загружается один раз в bootstrap и пробрасывается
// в каждый процессор.

import { z } from 'zod';

const schema = z.object({
  PHASH_DUPLICATE_THRESHOLD: z.coerce.number().int().min(0).max(64).default(8),
  PHASH_SCAN_LIMIT: z.coerce.number().int().min(100).max(50_000).default(5_000),

  FRAUD_TEXT_SIMHASH_THRESHOLD: z.coerce.number().int().min(0).max(64).default(8),
  FRAUD_TEXT_MIN_LENGTH: z.coerce.number().int().min(20).max(2000).default(80),
  FRAUD_TEXT_SCAN_LIMIT: z.coerce.number().int().min(100).max(50_000).default(5_000),

  FRAUD_SCORE_THRESHOLD: z.coerce.number().int().min(0).max(100).default(60),
  FRAUD_NEW_USER_HOURS: z.coerce.number().int().min(1).max(168).default(24),
});

export type AntifraudConfig = {
  phashDuplicateThreshold: number;
  phashScanLimit: number;
  textSimhashThreshold: number;
  textMinLength: number;
  textScanLimit: number;
  scoreThreshold: number;
  newUserHours: number;
};

export function loadAntifraudConfig(env: NodeJS.ProcessEnv = process.env): AntifraudConfig {
  const parsed = schema.parse(env);
  return {
    phashDuplicateThreshold: parsed.PHASH_DUPLICATE_THRESHOLD,
    phashScanLimit: parsed.PHASH_SCAN_LIMIT,
    textSimhashThreshold: parsed.FRAUD_TEXT_SIMHASH_THRESHOLD,
    textMinLength: parsed.FRAUD_TEXT_MIN_LENGTH,
    textScanLimit: parsed.FRAUD_TEXT_SCAN_LIMIT,
    scoreThreshold: parsed.FRAUD_SCORE_THRESHOLD,
    newUserHours: parsed.FRAUD_NEW_USER_HOURS,
  };
}
