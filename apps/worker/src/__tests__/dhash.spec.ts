import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { computeDHash, hammingDistance } from '../services/dhash.js';

async function solidColor(r: number, g: number, b: number, w = 64, h = 64): Promise<Buffer> {
  return sharp({
    create: {
      width: w,
      height: h,
      channels: 3,
      background: { r, g, b },
    },
  })
    .png()
    .toBuffer();
}

async function decreasingGradient(): Promise<Buffer> {
  const w = 64;
  const h = 64;
  const buf = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const v = 255 - Math.floor((x / w) * 255);
      buf[i] = v;
      buf[i + 1] = v;
      buf[i + 2] = v;
    }
  }
  return sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
}

describe('dHash', () => {
  it('returns 16-char hex string', async () => {
    const img = await solidColor(120, 120, 120);
    const hash = await computeDHash(img);
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('produces identical hash for identical image', async () => {
    const img = await solidColor(50, 100, 200);
    const a = await computeDHash(img);
    const b = await computeDHash(img);
    expect(a).toBe(b);
  });

  it('hash differs for visually different images', async () => {
    const a = await computeDHash(await solidColor(0, 0, 0));
    const b = await computeDHash(await decreasingGradient());
    expect(a).not.toBe(b);
  });

  it('hamming distance is 0 for equal hashes', () => {
    expect(hammingDistance('aaaa1234bbbb5678', 'aaaa1234bbbb5678')).toBe(0);
  });

  it('hamming distance counts bit differences', () => {
    // 0x01 = ...0001, 0x03 = ...0011 → differ by 1 bit.
    expect(hammingDistance('0000000000000001', '0000000000000003')).toBe(1);
  });
});
