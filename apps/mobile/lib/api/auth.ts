import type { LoginDto, LoginResultDto, UserDto } from "@avto05/types";
import { CaptchaChallengeResponse, CaptchaVerifyResponse } from "@avto05/validators";
import type { z } from "zod";

import { apiFetch } from "../api";
import { clearTokens } from "../auth";

export type RegisterDto = {
  email: string;
  password: string;
  name?: string;
  captchaToken: string;
};

export type RegisterResultDto = {
  userId: string;
  emailVerificationRequired: true;
};

export type ForgotPasswordDto = {
  email: string;
  captchaToken: string;
};

export type CaptchaChallengeDto = z.infer<typeof CaptchaChallengeResponse>;
export type CaptchaPassDto = z.infer<typeof CaptchaVerifyResponse>;

export const authApi = {
  async captcha(): Promise<CaptchaChallengeDto> {
    const body = await apiFetch<unknown>("GET", "/auth/captcha", undefined, { auth: false });
    return CaptchaChallengeResponse.parse(body);
  },

  async verifyCaptcha(body: { id: string; x: number }): Promise<CaptchaPassDto> {
    const pass = await apiFetch<unknown>("POST", "/auth/captcha/verify", body, { auth: false });
    return CaptchaVerifyResponse.parse(pass);
  },

  login(body: LoginDto): Promise<LoginResultDto> {
    return apiFetch<LoginResultDto>("POST", "/auth/login", body, { auth: false });
  },

  register(body: RegisterDto): Promise<RegisterResultDto> {
    return apiFetch<RegisterResultDto>("POST", "/auth/register", body, { auth: false });
  },

  forgotPassword(body: ForgotPasswordDto): Promise<void> {
    return apiFetch<void>("POST", "/auth/password/forgot", body, { auth: false });
  },

  me(): Promise<UserDto> {
    return apiFetch<UserDto>("GET", "/auth/me");
  },

  async logout(refreshToken?: string): Promise<void> {
    try {
      await apiFetch<void>("POST", "/auth/logout", refreshToken ? { refreshToken } : {});
    } finally {
      await clearTokens();
    }
  },
};
