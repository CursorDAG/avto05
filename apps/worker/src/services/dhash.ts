import sharp from 'sharp';

// Вычисляет 64-битный difference hash. Resize до 9x8 grayscale, для каждой
// строки сравниваем соседние пиксели слева направо (8 сравнений × 8 строк).
// Стабилен к незначительным изменениям яркости, ресайзу, JPEG-артефактам;
// меняется при кадрировании и сильных правках.
//
// Возвращает hex-строку 16 символов.
export async function computeDHash(input: Buffer): Promise<string> {
  const { data } = await sharp(input)
    .removeAlpha()
    .grayscale()
    .resize(9, 8, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = 0n;
  let bitIndex = 0n;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = data[row * 9 + col]!;
      const right = data[row * 9 + col + 1]!;
      if (left > right) {
        bits |= 1n << bitIndex;
      }
      bitIndex++;
    }
  }
  return bits.toString(16).padStart(16, '0');
}

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let xor = BigInt('0x' + a) ^ BigInt('0x' + b);
  let count = 0;
  while (xor > 0n) {
    if (xor & 1n) count++;
    xor >>= 1n;
  }
  return count;
}
