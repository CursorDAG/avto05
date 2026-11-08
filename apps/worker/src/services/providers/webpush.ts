// [track-H] Web Push (VAPID) провайдер на базе web-push.
//
// Раньше payload не шифровался: слали пустой RFC 8291 body, а SW показывал
// fallback-текст. Теперь шифрование (RFC 8291) и VAPID-JWT (RFC 8292) делает
// библиотека web-push — она же валидирует ключи при старте.
//
// Fallback: если VAPID-ключи не заданы (dev/CI) — канал no-op с warn, чтобы
// jobs не падали и не ретраились бесконечно.

import type { Logger } from 'pino';
import webpush from 'web-push';

export interface VapidConfig {
  publicKey: string; // base64url, 65 байт после decode
  privateKey: string; // base64url, 32 байта после decode
  subject: string; // 'mailto:avto05@3k.su'
}

export interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  badge?: string;
  tag?: string;
}

// Push-сервисы (FCM/APNs/Mozilla) принимают не больше 4096 байт зашифрованного
// сообщения, RFC 8291 добавляет ~103 байта обвязки. Оставляем запас: body из
// NotificationEvent бывает до 2000 символов, а кириллица — 2 байта на символ.
const MAX_PAYLOAD_BYTES = 3800;
const PUSH_TTL_SECONDS = 24 * 60 * 60;

export class SubscriptionGoneError extends Error {
  readonly gone = true;

  constructor(message: string) {
    super(message);
    this.name = 'SubscriptionGoneError';
  }
}

export class WebPushProvider {
  readonly id = 'web-push';

  private readonly configured: boolean;

  constructor(
    cfg: VapidConfig | null,
    private readonly logger: Logger,
  ) {
    let configured = false;
    if (cfg && cfg.publicKey && cfg.privateKey) {
      try {
        webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
        configured = true;
      } catch (err) {
        // Битые ключи в env не должны ронять весь worker: канал выключается,
        // ошибка видна в логах на старте.
        this.logger.error(
          { err: errorMessage(err) },
          'webpush: invalid VAPID keys — push channel disabled',
        );
      }
    }
    this.configured = configured;
  }

  isAvailable(): boolean {
    return this.configured;
  }

  async send(subscription: WebPushSubscription, payload: PushPayload): Promise<void> {
    const endpoint = maskEndpoint(subscription.endpoint);
    if (!this.configured) {
      this.logger.warn({ endpoint }, 'webpush disabled (no VAPID keys) — push not sent');
      return;
    }

    const body = serializePayload(payload);
    try {
      const result = await webpush.sendNotification(subscription, body, {
        TTL: PUSH_TTL_SECONDS,
      });
      this.logger.info(
        { endpoint, statusCode: result.statusCode, bytes: Buffer.byteLength(body, 'utf8') },
        'webpush sent',
      );
    } catch (err) {
      const statusCode = statusCodeOf(err);
      if (statusCode === 404 || statusCode === 410) {
        // Подписка отозвана браузером — вызывающий код удаляет device из БД.
        throw new SubscriptionGoneError(`subscription gone: ${statusCode}`);
      }
      this.logger.error({ endpoint, statusCode, err: errorMessage(err) }, 'webpush send failed');
      throw err;
    }
  }
}

function serializePayload(payload: PushPayload): string {
  const full = JSON.stringify(payload);
  if (Buffer.byteLength(full, 'utf8') <= MAX_PAYLOAD_BYTES) return full;

  // Ужимаем только body: title/url нужны SW целиком, а тело можно обрезать.
  const withoutBody = JSON.stringify({ ...payload, body: '' });
  const budget = MAX_PAYLOAD_BYTES - Buffer.byteLength(withoutBody, 'utf8');
  return JSON.stringify({ ...payload, body: truncateUtf8(payload.body, Math.max(0, budget)) });
}

function truncateUtf8(value: string, maxBytes: number): string {
  if (maxBytes <= 0) return '';
  if (Buffer.byteLength(value, 'utf8') <= maxBytes) return value;
  let used = 0;
  let result = '';
  for (const char of value) {
    const size = Buffer.byteLength(char, 'utf8');
    if (used + size > maxBytes) break;
    used += size;
    result += char;
  }
  return result;
}

function statusCodeOf(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const value = (err as { statusCode?: unknown }).statusCode;
  return typeof value === 'number' ? value : undefined;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function maskEndpoint(endpoint: string): string {
  try {
    const url = new URL(endpoint);
    return `${url.host}/...`;
  } catch {
    return '***';
  }
}
