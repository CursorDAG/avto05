import { Throttle } from '@nestjs/throttler';

import { loadEnv, type AppEnv } from '../../config/env.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface RateLimitRule {
  /** Переменная окружения с лимитом; валидируется в config/env.ts. */
  env: keyof AppEnv;
  /** Окно фиксировано кодом: менять его через env — значит менять контракт. */
  ttl: number;
}

const RULES = {
  default: { env: 'THROTTLE_DEFAULT_LIMIT', ttl: MINUTE },
  listingCreate: { env: 'LISTING_CREATE_LIMIT', ttl: DAY },
  listingSubmit: { env: 'LISTING_SUBMIT_LIMIT', ttl: HOUR },
  listingContactReveal: { env: 'LISTING_CONTACT_REVEAL_LIMIT', ttl: HOUR },
  listingPhotoPresign: { env: 'LISTING_PHOTO_PRESIGN_PER_HOUR', ttl: HOUR },
  reviewCreate: { env: 'REVIEW_CREATE_LIMIT', ttl: HOUR },
  reviewReply: { env: 'REVIEW_REPLY_LIMIT', ttl: HOUR },
  reportCreate: { env: 'REPORT_CREATE_LIMIT', ttl: MINUTE },
  conversationMessage: { env: 'CONVERSATION_MESSAGE_LIMIT', ttl: MINUTE },
  vehicleReport: { env: 'VEHICLE_REPORT_LIMIT', ttl: MINUTE },
  gibdd: { env: 'GIBDD_LIMIT', ttl: MINUTE },
  vinOcr: { env: 'VIN_OCR_LIMIT', ttl: MINUTE },
  billing: { env: 'BILLING_LIMIT', ttl: HOUR },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RULES;

/**
 * @Throttle с лимитом из env. Значение резолвится на каждый запрос: декоратор
 * принимает только статику, а пороги должны меняться без пересборки (dev/e2e
 * не должны упираться в прод-пороги).
 */
export function RateLimit(name: RateLimitName): MethodDecorator & ClassDecorator {
  const { env, ttl } = RULES[name];
  return Throttle({
    default: {
      limit: () => Number(loadEnv()[env]),
      ttl,
    },
  });
}
