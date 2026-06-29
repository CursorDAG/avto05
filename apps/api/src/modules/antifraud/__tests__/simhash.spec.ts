// [track-K] SimHash юнит-тесты. Покрывают короткий текст (мало токенов),
// длинный текст и устойчивость к мелким правкам (близкий, но не идентичный).

import { describe, expect, it } from 'vitest';

import { computeSimHash, simhashHamming } from '../simhash.js';

describe('computeSimHash', () => {
  it('возвращает 16-символьную hex строку', () => {
    const hash = computeSimHash('Toyota Camry 2018 в идеальном состоянии');
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('один и тот же текст — детерминированный hash', () => {
    const text = 'Продаю Lada Vesta 2019, пробег 80 тыс. км, не битый';
    expect(computeSimHash(text)).toBe(computeSimHash(text));
  });

  it('пустой и слишком короткий текст возвращает нулевой хеш', () => {
    expect(computeSimHash('')).toBe('0000000000000000');
    expect(computeSimHash('a')).toBe('0000000000000000');
  });

  it('hamming мал для слегка изменённого длинного текста (≤ 20 бит из 64)', () => {
    const a =
      'Продаю Toyota Camry 2018 года выпуска. Двигатель 2.5 литра, автомат, ' +
      'передний привод. Пробег 65 тысяч километров, кузов в идеальном состоянии. ' +
      'Один владелец по ПТС, не битый, не крашен, обслуживался у официального дилера.';
    const b =
      'Продаю Toyota Camry 2018 года. Двигатель 2.5 литра, автомат, ' +
      'передний привод. Пробег 65 тысяч километров, кузов в отличном состоянии. ' +
      'Один владелец по ПТС, не битый, не крашен, обслуживался у официального дилера.';
    const distance = simhashHamming(computeSimHash(a), computeSimHash(b));
    // На длинном тексте с двумя точечными изменениями SimHash на биграммах
    // даёт <20 бит из 64; 32 бита было бы разными текстами.
    expect(distance).toBeLessThanOrEqual(20);
    expect(distance).toBeGreaterThan(0);
  });

  it('hamming = 0 для идентичного текста', () => {
    const text =
      'Продаю Toyota Camry 2018 года выпуска. Двигатель 2.5 литра, автомат.';
    expect(simhashHamming(computeSimHash(text), computeSimHash(text))).toBe(0);
  });

  it('hamming большой для разных текстов', () => {
    const a =
      'Продаю Toyota Camry 2018 года, пробег 65 тыс. км. Машина в идеальном состоянии.';
    const b =
      'Сдаю однокомнатную квартиру на длительный срок в центре Махачкалы рядом с парком.';
    expect(simhashHamming(computeSimHash(a), computeSimHash(b))).toBeGreaterThan(15);
  });

  it('hamming infinite для разной длины', () => {
    expect(simhashHamming('aaaa', 'aaaaaa')).toBe(Number.POSITIVE_INFINITY);
  });
});
