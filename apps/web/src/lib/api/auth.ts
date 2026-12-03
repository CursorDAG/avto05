import type {
  ChangeEmailDto,
  ConfirmAvatarDto,
  ConfirmAvatarResultDto,
  ConfirmEmailChangeDto,
  EmailResendDto,
  EmailVerifyDto,
  LoginDto,
  LoginResultDto,
  PasswordChangeDto,
  PasswordForgotDto,
  PasswordResetDto,
  PhoneConfirmDto,
  PhoneConfirmResultDto,
  PhoneResendDto,
  PhoneStartDto,
  PhoneStartResultDto,
  RegisterDto,
  RegisterResultDto,
  UpdateMeDto,
  UserDto,
  VerifiedPhoneDto,
} from '@avto05/types';

import { clearSessionMarker, setSessionMarker } from '../auth/session-marker';

import { apiFetch } from './client';
import { clearAccessToken, setAccessToken } from './token-store';

// Шапка и кабинет живут в client-components и узнают о смене сессии только
// из этого события: router.refresh() состояние клиентских компонентов не сбрасывает.
export const AUTH_CHANGED_EVENT = 'avto05:auth-changed';

function notifyAuthChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

async function loginAndStore(path: string, body: unknown): Promise<LoginResultDto> {
  const result = await apiFetch<LoginResultDto>(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const token = (result as unknown as { accessToken?: string }).accessToken;
  if (token) {
    setAccessToken(token);
    setSessionMarker();
  }
  notifyAuthChanged();
  return result;
}

export const authApi = {
  login: (body: LoginDto) => loginAndStore('/auth/login', body),
  register: (body: RegisterDto) =>
    apiFetch<RegisterResultDto>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  logout: async () => {
    try {
      return await apiFetch<{ ok: true }>('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } finally {
      clearAccessToken();
      clearSessionMarker();
      notifyAuthChanged();
    }
  },
  emailVerify: (body: EmailVerifyDto) =>
    apiFetch<{ ok: true }>('/auth/email/verify', { method: 'POST', body: JSON.stringify(body) }),
  emailResend: (body: EmailResendDto) =>
    apiFetch<{ ok: true }>('/auth/email/resend', { method: 'POST', body: JSON.stringify(body) }),
  resendMyEmail: () =>
    apiFetch<{ ok: true }>('/auth/email/resend-me', { method: 'POST', body: JSON.stringify({}) }),
  forgotPassword: (body: PasswordForgotDto) =>
    apiFetch<{ ok: true }>('/auth/password/forgot', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resetPassword: (body: PasswordResetDto) =>
    apiFetch<{ ok: true }>('/auth/password/reset', { method: 'POST', body: JSON.stringify(body) }),
  changePassword: (body: PasswordChangeDto) =>
    apiFetch<{ ok: true }>('/auth/password/change', { method: 'POST', body: JSON.stringify(body) }),
};

export const meApi = {
  get: () => apiFetch<UserDto>('/me', { method: 'GET' }),
  patch: (body: UpdateMeDto) =>
    apiFetch<UserDto>('/me', { method: 'PATCH', body: JSON.stringify(body) }),
  emailChange: (body: ChangeEmailDto) =>
    apiFetch<{ ok: true }>('/me/email/change', { method: 'POST', body: JSON.stringify(body) }),
  emailConfirm: (body: ConfirmEmailChangeDto) =>
    apiFetch<{ ok: true }>('/me/email/confirm', { method: 'POST', body: JSON.stringify(body) }),
  avatarUploadUrl: (file: File) =>
    apiFetch<{ uploadUrl: string; fileKey: string; expiresAt: string }>('/me/avatar/upload-url', {
      method: 'POST',
      headers: {
        'content-type-target': file.type,
        'content-length-target': String(file.size),
      },
      body: JSON.stringify({}),
    }),
  avatarConfirm: (body: ConfirmAvatarDto) =>
    apiFetch<ConfirmAvatarResultDto>('/me/avatar/confirm', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

export const verificationApi = {
  status: () => apiFetch<{ verified: boolean }>('/verification/phone/status', { method: 'GET' }),
  // [contract-change 2026-12-03] Список подтверждённых номеров: форма
  // объявления подставляет основной номер в необязательное поле телефона.
  verifiedPhones: () =>
    apiFetch<{ items: VerifiedPhoneDto[] }>('/me/verified-phones', { method: 'GET' }),
  removePhone: (id: string) =>
    apiFetch<{ ok: true }>(`/me/verified-phones/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  start: (body: PhoneStartDto) =>
    apiFetch<PhoneStartResultDto>('/verification/phone/start', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  confirm: (body: PhoneConfirmDto) =>
    apiFetch<PhoneConfirmResultDto>('/verification/phone/confirm', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resend: (body: PhoneResendDto) =>
    apiFetch<{ requestId: string; channel: string; resendAvailableInSec: number }>(
      '/verification/phone/resend',
      { method: 'POST', body: JSON.stringify(body) },
    ),
};
