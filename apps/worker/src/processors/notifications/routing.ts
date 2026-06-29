// [track-H] Дубликат resolveChannels из api для использования внутри worker.
// Не импортируем из api, потому что worker не должен зависеть от его модулей.
// Контракт един через packages/validators (DEFAULT_CHANNEL_MATRIX, CRITICAL_WHATSAPP_EVENTS).

import {
  CRITICAL_WHATSAPP_EVENTS,
  DEFAULT_CHANNEL_MATRIX,
  type NotificationChannelKey,
  type NotificationEventType,
} from '@avto05/validators';

export interface NotificationPreferenceLike {
  email: boolean;
  push: boolean;
  sms: boolean;
  telegram: boolean;
  channels: unknown;
  telegramChatId: string | null;
}

export interface UserContextLike {
  hasVerifiedPhone: boolean;
  hasWebPushSubscription: boolean;
}

export interface ResolvedChannels {
  email: boolean;
  push: boolean;
  telegram: boolean;
  whatsapp: boolean;
}

export function resolveChannels(input: {
  eventType: NotificationEventType;
  preference: NotificationPreferenceLike | null;
  ctx: UserContextLike;
}): ResolvedChannels {
  const { eventType, preference, ctx } = input;
  const matrix = readMatrix(preference?.channels);
  const isAllowed = (channel: NotificationChannelKey): boolean => {
    const sub = matrix[channel];
    if (sub && eventType in sub) return Boolean(sub[eventType]);
    const def = DEFAULT_CHANNEL_MATRIX[channel];
    return Boolean(def?.[eventType]);
  };
  return {
    email: (preference?.email ?? true) && isAllowed('EMAIL'),
    push: (preference?.push ?? true) && ctx.hasWebPushSubscription && isAllowed('PUSH'),
    telegram:
      (preference?.telegram ?? false) &&
      Boolean(preference?.telegramChatId) &&
      isAllowed('TELEGRAM'),
    whatsapp: ctx.hasVerifiedPhone && CRITICAL_WHATSAPP_EVENTS.has(eventType),
  };
}

function readMatrix(raw: unknown): Record<string, Record<string, boolean> | undefined> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, Record<string, boolean>> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v && typeof v === 'object') {
      const inner: Record<string, boolean> = {};
      for (const [ek, ev] of Object.entries(v as Record<string, unknown>)) {
        inner[ek] = Boolean(ev);
      }
      out[k] = inner;
    }
  }
  return out;
}
