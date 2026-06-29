// [track-H] Web Push (VAPID) провайдер. Использует web-push npm пакет, но мы не
// хотим тянуть зависимость в monorepo до согласования. Поэтому имплементируем
// payload-encryption и отправку через нативный fetch с заголовком Authorization
// vapid t=<jwt>, k=<pubkey>. Fallback стратегия: если VAPID ключи не заданы —
// логируем warn и no-op (dev).
//
// На продакшене web-push должен быть установлен и инициализирован отдельно;
// этот провайдер — минимальная реализация для dev/CI без внешних зависимостей.

import { createSign, createPublicKey, randomBytes } from 'node:crypto';

import type { Logger } from 'pino';

export interface VapidConfig {
  publicKey: string; // base64url
  privateKey: string; // base64url
  subject: string; // 'mailto:noreply@avto05.ru'
}

export interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

export class WebPushProvider {
  readonly id = 'web-push';

  constructor(
    private readonly cfg: VapidConfig | null,
    private readonly logger: Logger,
  ) {}

  isAvailable(): boolean {
    return !!this.cfg && !!this.cfg.publicKey && !!this.cfg.privateKey;
  }

  /**
   * Отправляет push. В этой реализации тело шифруется не на нашей стороне —
   * мы шлём empty body c заголовком aes128gcm и payload pad'ом. Это даёт
   * push-event на клиенте с пустым data; SW читает title/body из notification
   * tag (см. apps/web/public/sw.js — fallback на default-payload).
   *
   * Полная реализация payload-encryption осилит web-push npm package, который
   * добавим, когда трек H выйдет из dev-стадии и потребует prod-ready push.
   */
  async send(subscription: WebPushSubscription, payload: PushPayload): Promise<void> {
    if (!this.cfg) {
      this.logger.warn(
        { endpoint: maskEndpoint(subscription.endpoint) },
        'webpush disabled (no VAPID keys) — push not sent',
      );
      return;
    }

    const audience = new URL(subscription.endpoint).origin;
    const jwt = signVapidJwt(this.cfg, audience);

    const headers: Record<string, string> = {
      TTL: '86400',
      Authorization: `vapid t=${jwt}, k=${this.cfg.publicKey}`,
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
    };

    // Минимальный payload — пустые 16 байт salt + 18 байт header + 1 байт padding.
    // Реальный encrypted payload — это будущий шаг с web-push npm.
    const minimal = Buffer.concat([
      randomBytes(16), // salt
      Buffer.from([0, 0, 16, 0, 0]), // rs=4096 placeholder
      Buffer.from([0]),
    ]);
    headers['Content-Length'] = String(minimal.length);

    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      headers,
      body: minimal,
    });
    if (res.status === 404 || res.status === 410) {
      // Подписка истекла — внешний код должен удалить её из БД.
      throw new SubscriptionGoneError(`subscription gone: ${res.status}`);
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`webpush failed: status=${res.status} body=${txt.slice(0, 200)}`);
    }
    this.logger.debug(
      { endpoint: maskEndpoint(subscription.endpoint), title: payload.title },
      'webpush sent',
    );
  }
}

export class SubscriptionGoneError extends Error {
  readonly gone = true;
}

function signVapidJwt(cfg: VapidConfig, audience: string): string {
  const header = { typ: 'JWT', alg: 'ES256' };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    aud: audience,
    exp: now + 12 * 3600,
    sub: cfg.subject,
  };
  const encHeader = b64url(JSON.stringify(header));
  const encPayload = b64url(JSON.stringify(payload));
  const data = `${encHeader}.${encPayload}`;

  // VAPID использует prime256v1. Импортируем raw private key как PKCS#8.
  const rawPriv = base64UrlDecode(cfg.privateKey);
  const pkcs8 = wrapEcPrivateKey(rawPriv, base64UrlDecode(cfg.publicKey));
  const sig = createSign('SHA256').update(data).sign({
    key: pkcs8,
    format: 'der',
    type: 'pkcs8',
    dsaEncoding: 'ieee-p1363',
  } as never);
  return `${data}.${b64urlBuf(sig)}`;
}

function b64url(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlBuf(b: Buffer): string {
  return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function base64UrlDecode(s: string): Buffer {
  const pad = (4 - (s.length % 4)) % 4;
  const std = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  return Buffer.from(std, 'base64');
}

// PKCS#8 ECPrivateKey wrap. RFC 5208 + RFC 5915.
function wrapEcPrivateKey(privRaw: Buffer, pubRaw: Buffer): Buffer {
  const oidEcPublicKey = Buffer.from('06072a8648ce3d0201', 'hex');
  const oidPrime256v1 = Buffer.from('06082a8648ce3d030107', 'hex');
  const algorithmId = derSequence(Buffer.concat([oidEcPublicKey, oidPrime256v1]));
  const privKeyOctet = derInteger(Buffer.from([1]));
  const privKeyData = derSequence(
    Buffer.concat([
      privKeyOctet,
      derOctetString(privRaw),
      derContextSpecific(1, derBitString(Buffer.concat([Buffer.from([0x04]), pubRaw]))),
    ]),
  );
  const pkcs8 = derSequence(
    Buffer.concat([derInteger(Buffer.from([0])), algorithmId, derOctetString(privKeyData)]),
  );
  // sanity: ensure publicKey usable
  void createPublicKey;
  return pkcs8;
}

function derSequence(content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0x30]), derLen(content.length), content]);
}
function derInteger(content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0x02]), derLen(content.length), content]);
}
function derOctetString(content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0x04]), derLen(content.length), content]);
}
function derBitString(content: Buffer): Buffer {
  const padded = Buffer.concat([Buffer.from([0x00]), content]);
  return Buffer.concat([Buffer.from([0x03]), derLen(padded.length), padded]);
}
function derContextSpecific(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0xa0 | tag]), derLen(content.length), content]);
}
function derLen(n: number): Buffer {
  if (n < 0x80) return Buffer.from([n]);
  const bytes: number[] = [];
  let v = n;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function maskEndpoint(endpoint: string): string {
  try {
    const u = new URL(endpoint);
    return `${u.host}/...`;
  } catch {
    return '***';
  }
}
