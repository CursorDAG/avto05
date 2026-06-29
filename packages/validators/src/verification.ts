import { z } from "zod";
import { Id, Phone } from "./common.js";
import { OtpChannel } from "./enums.js";

export const PhoneStartRequest = z
  .object({
    phone: Phone,
    listingId: Id.optional(),
  })
  .openapi("PhoneStartRequest");

export const PhoneStartResponse = z
  .object({
    requestId: Id,
    channel: OtpChannel,
    maskedTarget: z.string(),
    resendAvailableInSec: z.number().int().nonnegative(),
    fallbackAvailable: z.literal("email").nullable(),
  })
  .openapi("PhoneStartResponse");

export const PhoneConfirmRequest = z
  .object({
    requestId: Id,
    code: z.string().regex(/^\d{4,8}$/),
  })
  .openapi("PhoneConfirmRequest");

export const PhoneConfirmResponse = z
  .object({
    verifiedPhoneId: Id,
    phone: Phone,
  })
  .openapi("PhoneConfirmResponse");

export const PhoneResendRequest = z
  .object({
    requestId: Id,
    useEmailFallback: z.boolean().optional(),
  })
  .openapi("PhoneResendRequest");

export const PhoneResendResponse = z
  .object({
    requestId: Id,
    channel: OtpChannel,
    resendAvailableInSec: z.number().int().nonnegative(),
  })
  .openapi("PhoneResendResponse");

// Подача документов на верификацию пользователя (passport).
export const SubmitVerificationRequest = z
  .object({
    passportDocUrl: z.string().url(),
    vehicleDocUrl: z.string().url().optional(),
  })
  .openapi("SubmitVerificationRequest");
