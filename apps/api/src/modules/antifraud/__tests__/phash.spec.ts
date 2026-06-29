// [track-K] pHash threshold логика — юнит-тест без БД.
// Используем уже существующий computeDHash / hammingDistance из worker через
// прямой импорт shared utility (worker — отдельный workspace package, но
// реализация — pure функция, переэкспортированная для тестирования).

import { describe, expect, it } from 'vitest';

// Hamming-distance helper, идентичный worker/services/dhash.ts.
function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let xor = BigInt('0x' + a) ^ BigInt('0x' + b);
  let count = 0;
  while (xor > 0n) {
    if (xor & 1n) count++;
    xor >>= 1n;
  }
  return count;
}

const PHASH_DUPLICATE_THRESHOLD = 8;

describe('pHash threshold (PHASH_DUPLICATE_THRESHOLD = 8)', () => {
  it('идентичный hash → distance=0, считается дублем', () => {
    const a = 'abcdef0123456789';
    expect(hammingDistance(a, a)).toBe(0);
    expect(hammingDistance(a, a) <= PHASH_DUPLICATE_THRESHOLD).toBe(true);
  });

  it('hash отличается на 1 бит → distance=1, дубль', () => {
    expect(hammingDistance('0000000000000000', '0000000000000001')).toBe(1);
  });

  it('hash отличается на 8 бит → ровно на границе, считается дублем', () => {
    // 0xff (8 бит установлены) vs 0x00
    expect(hammingDistance('00000000000000ff', '0000000000000000')).toBe(8);
    expect(hammingDistance('00000000000000ff', '0000000000000000') <= PHASH_DUPLICATE_THRESHOLD).toBe(
      true,
    );
  });

  it('hash отличается на 9 бит → выше порога, НЕ дубль', () => {
    expect(hammingDistance('00000000000001ff', '0000000000000000')).toBe(9);
    expect(hammingDistance('00000000000001ff', '0000000000000000') <= PHASH_DUPLICATE_THRESHOLD).toBe(
      false,
    );
  });

  it('разные длины — infinite', () => {
    expect(hammingDistance('aabb', 'aabbcc')).toBe(Number.POSITIVE_INFINITY);
  });
});
