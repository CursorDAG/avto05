import { randomBytes } from 'node:crypto';

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generateShortId(length = 6): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return out;
}

export function isShortId(value: string): boolean {
  if (value.length < 6 || value.length > 12) return false;
  return /^[A-Z0-9]+$/.test(value) && !/[01ILOU]/i.test(value);
}
