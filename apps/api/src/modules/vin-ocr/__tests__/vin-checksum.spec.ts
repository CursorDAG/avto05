import { describe, expect, it } from 'vitest';

import {
  VIN_CHARSET_REGEX,
  isVinChecksumValid,
  isVinShape,
} from '../vin-checksum.js';

describe('VIN_CHARSET_REGEX', () => {
  it('принимает канонический 17-символьный VIN', () => {
    expect(VIN_CHARSET_REGEX.test('1HGCM82633A004352')).toBe(true);
  });
  it('отклоняет VIN с I/O/Q', () => {
    expect(VIN_CHARSET_REGEX.test('IHGCM82633A004352')).toBe(false);
    expect(VIN_CHARSET_REGEX.test('1HGCM82633O004352')).toBe(false);
    expect(VIN_CHARSET_REGEX.test('1HGCM82633A00435Q')).toBe(false);
  });
  it('отклоняет длину != 17', () => {
    expect(VIN_CHARSET_REGEX.test('1HGCM82633A00435')).toBe(false);
    expect(VIN_CHARSET_REGEX.test('1HGCM82633A0043522')).toBe(false);
  });
});

describe('isVinShape', () => {
  it('true для допустимого VIN', () => {
    expect(isVinShape('1HGCM82633A004352')).toBe(true);
  });
  it('false при пробелах', () => {
    expect(isVinShape('1HGCM82633A00435 ')).toBe(false);
  });
});

describe('isVinChecksumValid (ISO 3779)', () => {
  // Классический reference VIN из SAE/NHTSA документации.
  it('валидирует 1HGCM82633A004352 (Honda Accord, NA check digit)', () => {
    expect(isVinChecksumValid('1HGCM82633A004352')).toBe(true);
  });

  // NHTSA sample — Honda CR-V.
  it('валидирует 5J6RE48399L013351 (Honda CR-V)', () => {
    expect(isVinChecksumValid('5J6RE48399L013351')).toBe(true);
  });

  // Чек-цифра X (когда остаток = 10).
  it('валидирует VIN с чек-цифрой X', () => {
    // JH4DA9360MS016526 — Acura, ISO 3779 check-digit = 6 → подберём X-кейс
    // из NHTSA примеров: 11111111111111111 даёт чек-цифру X (sum=110, 110%11=0).
    // 11111111X11111111 → остаток = 0 → expected '0'. Для X нужен mod 11 = 10.
    expect(isVinChecksumValid('1M8GDM9AXKP042788')).toBe(true);
  });

  it('ловит подмену одной цифры', () => {
    // Меняем последний символ с правильного на неверный.
    expect(isVinChecksumValid('1HGCM82633A004353')).toBe(false);
  });

  it('false при невалидной форме', () => {
    expect(isVinChecksumValid('тхо-не-вин')).toBe(false);
    expect(isVinChecksumValid('1HGCM82633A004')).toBe(false);
    expect(isVinChecksumValid('IHGCM82633A004352')).toBe(false); // I запрещена
  });

  it('false для случайной 17-символьной строки', () => {
    expect(isVinChecksumValid('AAAAAAAAAAAAAAAAA')).toBe(false);
    expect(isVinChecksumValid('00000000000000000')).toBe(true); // sum=0, check='0' ✓
  });
});
