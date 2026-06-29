import { describe, expect, it } from 'vitest';

import { isValidSlug, slugify } from '../slug.js';

describe('slugify', () => {
  it('lowercases latin', () => {
    expect(slugify('Toyota')).toBe('toyota');
  });

  it('transliterates Russian', () => {
    expect(slugify('Лада')).toBe('lada');
    expect(slugify('УАЗ')).toBe('uaz');
    expect(slugify('ГАЗ')).toBe('gaz');
    expect(slugify('Москвич')).toBe('moskvich');
  });

  it('handles digits and separators', () => {
    expect(slugify('Tiggo 7 Pro')).toBe('tiggo-7-pro');
    expect(slugify('3 series')).toBe('3-series');
  });

  it('collapses dashes', () => {
    expect(slugify('--A--B--')).toBe('a-b');
  });
});

describe('isValidSlug', () => {
  it('accepts well-formed', () => {
    expect(isValidSlug('lada')).toBe(true);
    expect(isValidSlug('lada-vesta')).toBe(true);
    expect(isValidSlug('3-series')).toBe(true);
    expect(isValidSlug('cs35plus')).toBe(true);
  });
  it('rejects malformed', () => {
    expect(isValidSlug('')).toBe(false);
    expect(isValidSlug('-lada')).toBe(false);
    expect(isValidSlug('lada-')).toBe(false);
    expect(isValidSlug('Lada')).toBe(false);
    expect(isValidSlug('a--b')).toBe(false);
  });
});
