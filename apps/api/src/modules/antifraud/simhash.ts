// [track-K] SimHash 64-bit для дедупликации описаний.
// Алгоритм: токенизация → биграммы (n=2) для устойчивости к перестановкам слов
// → FNV-1a 64-bit на токенах → весовое суммирование позиций → знаковая
// проекция в 64-битный hash. Hex-строка фиксированной длины 16.
//
// Hamming distance двух SimHash коррелирует с косинусным сходством:
// distance ≤ 3..4 на длинных текстах = почти дубликат, ≤ 8 на коротких
// текстах допускает дубликат. Порог конфигурируется через ENV.

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK64 = 0xffffffffffffffffn;

function fnv1a64(input: string): bigint {
  let h = FNV_OFFSET;
  for (let i = 0; i < input.length; i++) {
    h = (h ^ BigInt(input.charCodeAt(i) & 0xff)) & MASK64;
    h = (h * FNV_PRIME) & MASK64;
  }
  return h;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/u)
    .filter((t) => t.length >= 2);
}

function bigrams(tokens: string[]): string[] {
  if (tokens.length < 2) return tokens;
  const out: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    out.push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return out;
}

export function computeSimHash(text: string): string {
  const tokens = tokenize(text);
  const features = tokens.length < 4 ? tokens : bigrams(tokens);
  if (features.length === 0) return '0'.repeat(16);

  const v = new Array<number>(64).fill(0);
  for (const feat of features) {
    let h = fnv1a64(feat);
    for (let bit = 0; bit < 64; bit++) {
      if ((h & 1n) === 1n) v[bit]! += 1;
      else v[bit]! -= 1;
      h >>= 1n;
    }
  }
  let result = 0n;
  for (let bit = 0; bit < 64; bit++) {
    if (v[bit]! > 0) result |= 1n << BigInt(bit);
  }
  return result.toString(16).padStart(16, '0');
}

export function simhashHamming(a: string, b: string): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let xor = BigInt('0x' + a) ^ BigInt('0x' + b);
  let count = 0;
  while (xor > 0n) {
    if (xor & 1n) count++;
    xor >>= 1n;
  }
  return count;
}
