import { z } from "zod";
import { DateTime, Id, PageOf } from "./common.js";
import { UserPrivate, UserPublic } from "./auth.js";
import { NotificationChannel, DevicePlatform } from "./enums.js";

export const UpdateMeRequest = z
  .object({
    name: z.string().min(1).max(128).optional(),
    region: z.string().max(64).optional(),
    city: z.string().max(64).optional(),
    avatarUrl: z.string().url().optional(),
  })
  .openapi("UpdateMeRequest");

export const ChangeEmailRequest = z
  .object({
    newEmail: z.string().email(),
    currentPassword: z.string().min(8),
  })
  .openapi("ChangeEmailRequest");

export const ConfirmEmailChangeRequest = z
  .object({ token: z.string().min(8).max(512) })
  .openapi("ConfirmEmailChangeRequest");

export const AvatarUploadUrlResponse = z
  .object({
    uploadUrl: z.string().url(),
    fileKey: z.string(),
    expiresAt: DateTime,
  })
  .openapi("AvatarUploadUrlResponse");

export const ConfirmAvatarRequest = z
  .object({ fileKey: z.string().min(1).max(512) })
  .openapi("ConfirmAvatarRequest");

export const ConfirmAvatarResponse = z
  .object({ avatarUrl: z.string().url() })
  .openapi("ConfirmAvatarResponse");

export const VerifiedPhoneDto = z
  .object({
    id: Id,
    phone: z.string(),
    verifiedAt: DateTime,
    verifiedVia: z.enum(["WHATSAPP", "EMAIL"]),
    isPrimary: z.boolean(),
  })
  .openapi("VerifiedPhoneDto");

export const VerifiedPhonesResponse = z
  .object({ items: z.array(VerifiedPhoneDto) })
  .openapi("VerifiedPhonesResponse");

export const NotificationPreferenceDto = z
  .object({
    push: z.boolean(),
    email: z.boolean(),
    sms: z.boolean(),
    telegram: z.boolean(),
    telegramChatId: z.string().nullable(),
    channels: z.record(z.string(), z.boolean()),
  })
  .openapi("NotificationPreferenceDto");

export const UpdateNotificationPreferenceRequest = NotificationPreferenceDto.partial().openapi(
  "UpdateNotificationPreferenceRequest",
);

export const NotificationDto = z
  .object({
    id: Id,
    type: z.string(),
    title: z.string(),
    body: z.string(),
    meta: z.record(z.string(), z.unknown()),
    readAt: DateTime.nullable(),
    createdAt: DateTime,
  })
  .openapi("NotificationDto");

export const NotificationListResponse = PageOf(NotificationDto).openapi("NotificationListResponse");

export const RegisterDeviceRequest = z
  .object({
    platform: DevicePlatform,
    token: z.string().min(8).max(512),
    appVersion: z.string().max(32).optional(),
  })
  .openapi("RegisterDeviceRequest");

export const DeviceDto = z
  .object({
    id: Id,
    platform: DevicePlatform,
    appVersion: z.string().nullable(),
    lastSeen: DateTime,
    createdAt: DateTime,
  })
  .openapi("DeviceDto");

export const PublicUserDto = UserPublic.openapi("PublicUserDto");
export const PrivateUserDto = UserPrivate.openapi("PrivateUserDto");

// Re-export for typing convenience.
export { NotificationChannel };
