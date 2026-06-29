import type { LoginDto, LoginResultDto, UserDto } from "@avto05/types";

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

export const authApi = {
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
