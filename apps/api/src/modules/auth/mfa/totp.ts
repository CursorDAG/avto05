import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// RFC 6238 TOTP (SHA-1, 6 цифр, шаг 30с) без внешних зависимостей:
// приложение-аутентификатор и сервер считают одно и то же из общего секрета.
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function decodeBase32(secret: string): Buffer {
  const normalized = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of normalized) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) throw new Error('mfa_secret_invalid');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** 20 байт = 160 бит энтропии, как рекомендует RFC 4226. */
export function generateTotpSecret(byteLength = 20): string {
  return encodeBase32(randomBytes(byteLength));
}

function hotp(key: Buffer, counter: number, digits: number): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(counterBuffer).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary =
    ((hmac[offset]! & 0x7f) << 24) |
    (hmac[offset + 1]! << 16) |
    (hmac[offset + 2]! << 8) |
    hmac[offset + 3]!;
  return (binary % 10 ** digits).toString().padStart(digits, '0');
}

export function totpStep(atMs: number = Date.now()): number {
  return Math.floor(atMs / 1000 / TOTP_STEP_SECONDS);
}

export function totpCode(secret: string, atMs: number = Date.now(), digits = TOTP_DIGITS): string {
  return hotp(decodeBase32(secret), totpStep(atMs), digits);
}

export interface TotpVerification {
  valid: boolean;
  /** Счётчик шага, на котором совпало: нужен для защиты от повторного использования кода. */
  step: number;
}

/**
 * Проверяет код с окном ±1 шаг (дрейф часов). Возвращает шаг, на котором код
 * совпал, чтобы вызывающий мог записать его в mfaLastStep и запретить повтор.
 */
export function verifyTotp(
  secret: string,
  token: string,
  options: { at?: number; window?: number; digits?: number } = {},
): TotpVerification {
  const digits = options.digits ?? TOTP_DIGITS;
  const at = options.at ?? Date.now();
  const window = options.window ?? 1;
  const normalized = token.replace(/\s/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) return { valid: false, step: 0 };

  const key = decodeBase32(secret);
  const current = totpStep(at);
  for (let offset = -window; offset <= window; offset += 1) {
    const step = current + offset;
    const expected = hotp(key, step, digits);
    if (
      expected.length === normalized.length &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))
    ) {
      return { valid: true, step };
    }
  }
  return { valid: false, step: 0 };
}

/**
 * Резервные коды: 8 символов base32 (`XXXX-XXXX`), 10 штук. Показываются один
 * раз, в БД лежат только sha256-хеши — используются вместо TOTP, если телефон
 * потерян.
 */
export function generateRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const raw = encodeBase32(randomBytes(5));
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  });
}

export function otpauthUrl(input: { issuer: string; account: string; secret: string }): string {
  const label = encodeURIComponent(`${input.issuer}:${input.account}`);
  const params = new URLSearchParams({
    secret: input.secret,
    issuer: input.issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
