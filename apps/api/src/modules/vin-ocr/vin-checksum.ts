// ISO 3779 / SAE J853 — VIN check digit (позиция 9, индекс 8).
// Североамериканские VIN обязательно валидируют чек-цифру; европейские/азиатские
// производители её часто не используют, но если позиция 9 — допустимый символ
// для чек-цифры и совпадает с расчётной — это сильный сигнал валидности.

const TRANSLIT: Readonly<Record<string, number>> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5,         P: 7,    R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
  '0': 0, '1': 1, '2': 2, '3': 3, '4': 4,
  '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
};

const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2] as const;

export const VIN_CHARSET_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;

export function isVinShape(vin: string): boolean {
  return VIN_CHARSET_REGEX.test(vin);
}

// Возвращает true только если VIN проходит ISO 3779 чек-цифру.
// Для VIN'ов без NA-чек-цифры (большинство европейских) — вернёт false,
// поэтому используется как сигнал, а не жёсткая валидация. Сама по себе
// форма (17 символов из правильного алфавита) проверяется отдельно.
export function isVinChecksumValid(vin: string): boolean {
  if (!isVinShape(vin)) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const ch = vin[i]!;
    const value = TRANSLIT[ch];
    if (value === undefined) return false;
    sum += value * WEIGHTS[i]!;
  }
  const remainder = sum % 11;
  const expected = remainder === 10 ? 'X' : String(remainder);
  return vin[8] === expected;
}
