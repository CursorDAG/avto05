import { z } from "zod";
import { CaptchaToken, DateTime, Email, Id, Password } from "./common.js";
import { UserRole, UserStatus } from "./enums.js";

export const UserPublic = z
  .object({
    id: Id,
    name: z.string(),
    avatarUrl: z.string().url().nullable(),
    rating: z.number().min(0).max(5),
    reviewsCount: z.number().int().nonnegative(),
    isDealer: z.boolean(),
    region: z.string().nullable(),
    city: z.string().nullable(),
    createdAt: DateTime,
  })
  .openapi("UserPublic");

export const UserPrivate = UserPublic.extend({
  email: Email,
  emailVerifiedAt: DateTime.nullable(),
  role: UserRole,
  status: UserStatus,
}).openapi("UserPrivate");

export const TokenPair = z
  .object({
    accessToken: z.string().min(1),
    refreshToken: z.string().min(1),
    expiresIn: z.number().int().positive().describe("seconds"),
  })
  .openapi("TokenPair");

// ---- /auth/captcha, /auth/captcha/verify ----
// Позиция выреза хранится только на сервере; клиент получает растровые
// картинки и присылает X кусочка в координатах исходного изображения.
export const CaptchaChallengeResponse = z
  .object({
    id: z.string().min(16).max(64),
    background: z.string().startsWith("data:image/"),
    piece: z.string().startsWith("data:image/"),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    pieceWidth: z.number().int().positive(),
    expiresIn: z.number().int().positive().describe("seconds"),
  })
  .openapi("CaptchaChallengeResponse");

export const CaptchaVerifyRequest = z
  .object({
    id: z.string().min(16).max(64),
    x: z.number().finite().min(0).max(1000),
  })
  .openapi("CaptchaVerifyRequest");

export const CaptchaVerifyResponse = z
  .object({
    token: z.string().min(1),
    expiresIn: z.number().int().positive().describe("seconds"),
  })
  .openapi("CaptchaVerifyResponse");

// ---- /auth/register ----
export const RegisterRequest = z
  .object({
    email: Email,
    password: Password,
    name: z.string().min(1).max(128).optional(),
    captchaToken: CaptchaToken,
  })
  .openapi("RegisterRequest");

export const RegisterResponse = z
  .object({
    userId: Id,
    emailVerificationRequired: z.literal(true),
  })
  .openapi("RegisterResponse");

// ---- /auth/login ----
export const LoginRequest = z
  .object({
    email: Email,
    password: Password,
    captchaToken: CaptchaToken,
  })
  .openapi("LoginRequest");

export const LoginResponse = TokenPair.extend({ user: UserPrivate }).openapi("LoginResponse");

// ---- /auth/refresh ----
export const RefreshRequest = z
  .object({ refreshToken: z.string().min(1) })
  .openapi("RefreshRequest");
export const RefreshResponse = TokenPair.openapi("RefreshResponse");

// ---- /auth/logout ----
export const LogoutRequest = z
  .object({ refreshToken: z.string().min(1).optional() })
  .openapi("LogoutRequest");

// ---- /auth/email/verify, /auth/email/resend ----
export const EmailVerifyRequest = z
  .object({ token: z.string().min(8).max(512) })
  .openapi("EmailVerifyRequest");

export const EmailResendRequest = z
  .object({ email: Email, captchaToken: CaptchaToken })
  .openapi("EmailResendRequest");

// ---- /auth/password/* ----
export const PasswordForgotRequest = z
  .object({ email: Email, captchaToken: CaptchaToken })
  .openapi("PasswordForgotRequest");

export const PasswordResetRequest = z
  .object({
    token: z.string().min(8).max(512),
    newPassword: Password,
  })
  .openapi("PasswordResetRequest");

export const PasswordChangeRequest = z
  .object({
    currentPassword: Password,
    newPassword: Password,
  })
  .openapi("PasswordChangeRequest");

// ---- /auth/me ----
export const AuthMeResponse = UserPrivate.openapi("AuthMeResponse");
