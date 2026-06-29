import type {
  DeviceDto,
  NotificationPreferenceDto,
  RegisterDeviceDto,
  UpdateNotificationPreferenceDto,
} from '@avto05/types';

import { apiFetch } from './client';

export const notificationsApi = {
  getPreferences: () =>
    apiFetch<NotificationPreferenceDto>('/me/notification-preferences', { method: 'GET' }),
  updatePreferences: (body: UpdateNotificationPreferenceDto) =>
    apiFetch<NotificationPreferenceDto>('/me/notification-preferences', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  list: (cursor?: string) => {
    const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return apiFetch<{ items: unknown[]; page: { nextCursor: string | null; limit: number } }>(
      `/me/notifications${qs}`,
      { method: 'GET' },
    );
  },
  readAll: () =>
    apiFetch<{ updated: number }>('/me/notifications/read-all', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  startTelegramLink: () =>
    apiFetch<{ code: string; botUsername: string; deepLink: string; expiresAt: string }>(
      '/auth/telegram/start',
      { method: 'POST', body: JSON.stringify({}) },
    ),
};

export const devicesApi = {
  list: () => apiFetch<DeviceDto[]>('/me/devices', { method: 'GET' }),
  register: (body: RegisterDeviceDto) =>
    apiFetch<DeviceDto>('/me/devices', { method: 'POST', body: JSON.stringify(body) }),
  remove: (id: string) => apiFetch<void>(`/me/devices/${id}`, { method: 'DELETE' }),
};
