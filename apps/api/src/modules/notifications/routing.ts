import {
  CRITICAL_WHATSAPP_EVENTS,
  DEFAULT_CHANNEL_MATRIX,
  type NotificationChannelKey,
  type NotificationEventType,
} from '@avto05/validators';

export interface ChannelMatrix {
  [channel: string]: { [eventType: string]: boolean } | undefined;
}

export interface ResolvedChannels {
  email: boolean;
  push: boolean;
  telegram: boolean;
  whatsapp: boolean;
}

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

/**
 * Маршрутизация события по каналам.
 *
 * Алгоритм: для каждого канала C проверяем
 *   1. master switch включён (preference[C] === true);
 *   2. внешние предусловия (verifiedPhone для WA, telegramChatId для TG, push subscription для PUSH);
 *   3. матрица channel × eventType: либо сохранённая, либо DEFAULT_CHANNEL_MATRIX.
 *
 * Worker не пытается отправлять в каналы без таргета — мы отсекаем здесь, а не
 * после ошибки провайдера, чтобы не плодить retry на заведомо мёртвых маршрутах.
 */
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

function readMatrix(raw: unknown): ChannelMatrix {
  if (!raw || typeof raw !== 'object') return {};
  const out: ChannelMatrix = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value && typeof value === 'object') {
      const entries: Record<string, boolean> = {};
      for (const [ek, ev] of Object.entries(value as Record<string, unknown>)) {
        entries[ek] = Boolean(ev);
      }
      out[key] = entries;
    } else if (typeof value === 'boolean') {
      // Совместимость со старыми плоскими preferences — boolean per event,
      // распределяем как PUSH/EMAIL обычные.
      out[key] = { '*': value } as never;
    }
  }
  return out;
}
