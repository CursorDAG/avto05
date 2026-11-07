// Реестр имён BullMQ очередей. Источник правды для всех треков, чтобы
// api/worker/A/D/H публиковали и потребляли job-ы по одинаковым ключам.
//
// Менять `as const` строки — breaking change для прод-очередей: оставленные
// в Redis job-ы перестанут находиться. При переименовании — drain старой
// очереди в воркере перед удалением.

import type { PromotionType } from '@avto05/validators';

export const QUEUES = {
  // C4: ресайз/AVIF/WebP, EXIF strip, dHash для ListingPhoto.
  listingImage: 'listing.image',
  // C6: cron-проверка PUBLISHED && publishedAt < now() - 60d → EXPIRED.
  listingExpire: 'listing.expire',
  // O4: inference ONNX (номера + лица) + Gaussian blur по bbox.
  photoBlur: 'photo.blur',
  // Зарезервировано для других треков (не реализуем здесь):
  mail: 'mail',
  mxCheck: 'mail.mx-check',
  whatsappOtp: 'whatsapp.otp',
  meiliIndex: 'search.index',
  // A5: удаление осиротевших аватаров после смены пользователем.
  // Payload: { fileKey: string }. Worker: HEAD → DELETE.
  avatarCleanup: 'avatar.cleanup',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

// ---- Job payloads ----

export interface ListingImageJobData {
  listingId: string;
  photoId: string;
  fileKey: string;
  authorId: string;
}

// O4: blur-воркер. Диспатчится из apps/api после confirm'а загрузки фото,
// параллельно с `listing.image` (обработка variants — независимый pipeline).
export interface PhotoBlurJobData {
  listingId: string;
  photoId: string;
  fileKey: string;
}

export interface ListingExpireJobData {
  // Пустой payload — cron-job сканирует БД.
  scheduledAt: string;
}

export interface AvatarCleanupJobData {
  fileKey: string;
}

// [track-D-phase4] Расширение контракта `listing.promotion-changed`:
// теперь та же очередь обслуживает не только promo-изменения (трек J), но и
// CRUD-события листинга (трек C → индекс Meili). Поле `action` опциональное
// для обратной совместимости с существующими издателями (payment-applied
// процессор не знает про `action` — там подразумевается 'upsert').
export type ListingReindexAction = 'upsert' | 'delete';

export interface ListingPromotionChangedPayload {
  listingId: string;
  // [contract-change 2026-10-31] Снимок активных продвижений на момент
  // события; consumer всё равно перечитывает листинг из БД, поле нужно для
  // логов и идемпотентного jobId.
  promotions: Array<{ type: PromotionType; until: string }>;
  reason: 'PAID' | 'EXPIRED' | 'REFUNDED' | 'CRUD';
  action?: ListingReindexAction;
}
