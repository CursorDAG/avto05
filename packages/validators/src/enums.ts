// Enum-литералы, синхронизированные вручную с packages/db/prisma/schema.prisma.
// TODO(F0.4-followup): сгенерировать автоматически через prisma-zod-generator или
// собственный скрипт, чтобы убрать дублирование. Пока — единый источник литералов
// для контрактов API; @prisma/client сюда не импортируется (тяжелая зависимость).

import { z } from 'zod';

export const UserRole = z.enum(['USER', 'DEALER', 'MODERATOR', 'ADMIN', 'SUPERADMIN']);
export type UserRole = z.infer<typeof UserRole>;

export const UserStatus = z.enum(['PENDING_EMAIL', 'ACTIVE', 'BANNED', 'DELETED']);
export type UserStatus = z.infer<typeof UserStatus>;

export const OtpPurpose = z.enum(['PHONE_VERIFICATION', 'EMAIL_VERIFICATION', 'PASSWORD_RESET']);
export type OtpPurpose = z.infer<typeof OtpPurpose>;

export const OtpChannel = z.enum(['WHATSAPP', 'EMAIL']);
export type OtpChannel = z.infer<typeof OtpChannel>;

export const VerificationStatus = z.enum(['PENDING', 'APPROVED', 'REJECTED']);
export type VerificationStatus = z.infer<typeof VerificationStatus>;

export const DealerStatus = z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']);
export type DealerStatus = z.infer<typeof DealerStatus>;

export const BodyType = z.enum([
  'SEDAN',
  'HATCHBACK',
  'WAGON',
  'SUV',
  'COUPE',
  'CABRIO',
  'PICKUP',
  'MINIVAN',
  'LIFTBACK',
  'CROSSOVER',
  'LIMO',
]);
export type BodyType = z.infer<typeof BodyType>;

export const FuelType = z.enum(['PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'GAS_LPG', 'GAS_CNG']);
export type FuelType = z.infer<typeof FuelType>;

export const Transmission = z.enum(['MANUAL', 'AUTOMATIC', 'ROBOT', 'CVT']);
export type Transmission = z.infer<typeof Transmission>;

export const DriveType = z.enum(['FWD', 'RWD', 'AWD']);
export type DriveType = z.infer<typeof DriveType>;

export const ListingStatus = z.enum([
  'DRAFT',
  'SUBMITTED',
  'AUTO_APPROVED',
  'NEEDS_HUMAN',
  'PUBLISHED',
  'REJECTED',
  'NEEDS_EDIT',
  'EXPIRED',
  'SOLD',
  'ARCHIVED',
  'REPORTED',
]);
export type ListingStatus = z.infer<typeof ListingStatus>;

export const PromotionType = z.enum(['BOOST', 'HIGHLIGHT', 'TOP', 'PREMIUM', 'URGENT']);
export type PromotionType = z.infer<typeof PromotionType>;

export const PtsType = z.enum(['ORIGINAL', 'DUPLICATE', 'ELECTRONIC']);
export type PtsType = z.infer<typeof PtsType>;

export const VehicleAccounting = z.enum(['RU', 'KG_GTD', 'KG_TPO', 'KG_QUOTA']);
export type VehicleAccounting = z.infer<typeof VehicleAccounting>;

export const Condition = z.enum(['NEW', 'USED', 'DAMAGED']);
export type Condition = z.infer<typeof Condition>;

export const Currency = z.enum(['RUB', 'USD', 'EUR']);
export type Currency = z.infer<typeof Currency>;

export const ReviewType = z.enum(['BUYER_TO_SELLER', 'SELLER_TO_BUYER']);
export type ReviewType = z.infer<typeof ReviewType>;

export const ReviewStatus = z.enum(['PENDING', 'APPROVED', 'REJECTED']);
export type ReviewStatus = z.infer<typeof ReviewStatus>;

export const ReportStatus = z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED']);
export type ReportStatus = z.infer<typeof ReportStatus>;

export const OrderStatus = z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']);
export type OrderStatus = z.infer<typeof OrderStatus>;

export const NotificationChannel = z.enum(['PUSH', 'EMAIL', 'SMS', 'TELEGRAM']);
export type NotificationChannel = z.infer<typeof NotificationChannel>;

export const ListingSort = z.enum([
  'RELEVANCE',
  'DATE_DESC',
  'PRICE_ASC',
  'PRICE_DESC',
  'MILEAGE_ASC',
  'YEAR_DESC',
  'POWER_DESC',
]);
export type ListingSort = z.infer<typeof ListingSort>;

export const DevicePlatform = z.enum(['IOS', 'ANDROID', 'WEB']);
export type DevicePlatform = z.infer<typeof DevicePlatform>;

// [track-W11] Parts foundation enums (зеркало Prisma).
export const ListingKind = z.enum(['VEHICLE', 'PART', 'WHEEL', 'PART_REQUEST']);
export type ListingKind = z.infer<typeof ListingKind>;

export const PartCondition = z.enum(['NEW', 'USED', 'REFURBISHED', 'FOR_REPAIR']);
export type PartCondition = z.infer<typeof PartCondition>;

export const PartOriginality = z.enum(['OEM', 'ORIGINAL', 'AFTERMARKET', 'UNKNOWN']);
export type PartOriginality = z.infer<typeof PartOriginality>;

export const DealerType = z.enum(['DEALERSHIP', 'DISMANTLING', 'PARTS_SHOP', 'SERVICE_STATION']);
export type DealerType = z.infer<typeof DealerType>;

export const WheelTireSeason = z.enum(['SUMMER', 'WINTER', 'ALL']);
export type WheelTireSeason = z.infer<typeof WheelTireSeason>;
