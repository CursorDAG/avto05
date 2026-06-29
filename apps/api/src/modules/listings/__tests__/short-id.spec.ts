import { describe, expect, it } from 'vitest';

import { generateShortId, isShortId } from '../short-id.js';

describe('shortId', () => {
  it('produces 6-char default ids', () => {
    const id = generateShortId();
    expect(id).toMatch(/^[A-Z0-9]{6}$/);
    expect(id.length).toBe(6);
  });

  it('avoids ambiguous chars 0/1/I/L/O/U', () => {
    for (let i = 0; i < 200; i++) {
      const id = generateShortId(8);
      expect(id).not.toMatch(/[01ILOU]/);
    }
  });

  it('isShortId accepts well-formed ids', () => {
    expect(isShortId('AV5K9Q')).toBe(true);
    expect(isShortId('XYZ234567')).toBe(true);
  });

  it('isShortId rejects ambiguous and short/long values', () => {
    expect(isShortId('AB12')).toBe(false);
    expect(isShortId('ABCDEFGHIJKLM')).toBe(false);
    expect(isShortId('AB1OO2')).toBe(false);
    expect(isShortId('ck12abcd0000xyz')).toBe(false);
  });
});
