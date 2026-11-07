import { describe, expect, it } from 'vitest';

import { hashRecoveryCode } from '../secret-box.js';
import {
  decodeBase32,
  encodeBase32,
  generateRecoveryCodes,
  generateTotpSecret,
  otpauthUrl,
  totpCode,
  totpStep,
  verifyTotp,
} from '../totp.js';

// RFC 6238, Appendix B: секрет — ASCII "12345678901234567890", SHA-1, 8 цифр.
const RFC_SECRET = encodeBase32(Buffer.from('12345678901234567890', 'utf8'));

describe('TOTP (RFC 6238)', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('time=%i → %s', (seconds, expected) => {
    expect(totpCode(RFC_SECRET, seconds * 1000, 8)).toBe(expected);
  });

  it('verifyTotp принимает текущий шаг и окно ±1', () => {
    const secret = generateTotpSecret();
    const now = 1_800_000_000_000;

    expect(verifyTotp(secret, totpCode(secret, now), { at: now })).toEqual({
      valid: true,
      step: totpStep(now),
    });
    expect(verifyTotp(secret, totpCode(secret, now - 30_000), { at: now }).valid).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, now + 30_000), { at: now }).valid).toBe(true);
  });

  it('verifyTotp отклоняет код вне окна, чужой код и мусор', () => {
    const secret = generateTotpSecret();
    const now = 1_800_000_000_000;

    expect(verifyTotp(secret, totpCode(secret, now - 90_000), { at: now }).valid).toBe(false);
    expect(verifyTotp(secret, totpCode(generateTotpSecret(), now), { at: now }).valid).toBe(false);
    expect(verifyTotp(secret, 'abcdef', { at: now }).valid).toBe(false);
    expect(verifyTotp(secret, '12345', { at: now }).valid).toBe(false);
  });

  it('base32 переживает round-trip', () => {
    const bytes = Buffer.from('Avto05 mfa secret payload', 'utf8');
    expect(decodeBase32(encodeBase32(bytes)).equals(bytes)).toBe(true);
  });

  it('резервные коды: 10 штук формата XXXX-XXXX, хеш не зависит от регистра и дефиса', () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[A-Z2-7]{4}-[A-Z2-7]{4}$/);

    const code = codes[0]!;
    expect(hashRecoveryCode(code.toLowerCase().replace('-', ' '))).toBe(hashRecoveryCode(code));
    expect(hashRecoveryCode(code)).not.toBe(code);
  });

  it('otpauthUrl содержит issuer, secret и параметры', () => {
    const secret = generateTotpSecret();
    const url = otpauthUrl({ issuer: 'Avto05.ru', account: 'sa@avto05.ru', secret });
    const parsed = new URL(url);

    expect(parsed.protocol).toBe('otpauth:');
    expect(parsed.host).toBe('totp');
    expect(parsed.searchParams.get('secret')).toBe(secret);
    expect(parsed.searchParams.get('issuer')).toBe('Avto05.ru');
    expect(parsed.searchParams.get('digits')).toBe('6');
    expect(parsed.searchParams.get('period')).toBe('30');
  });
});
