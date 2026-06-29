import { describe, expect, it } from 'vitest';

import { maskPhone, normalizePhone } from '../../src/modules/verification/verification.service.js';

describe('verification utils', () => {
  it('normalizePhone: добавляет + к E.164 без префикса', () => {
    expect(normalizePhone('79280000000')).toBe('+79280000000');
  });

  it('normalizePhone: пропускает корректный E.164', () => {
    expect(normalizePhone('+79280000000')).toBe('+79280000000');
  });

  it('normalizePhone: триммит пробелы', () => {
    expect(normalizePhone('  +79280000000  ')).toBe('+79280000000');
  });

  it('normalizePhone: невалид → null', () => {
    expect(normalizePhone('+0928')).toBeNull();
    expect(normalizePhone('not-a-phone')).toBeNull();
    expect(normalizePhone('+0' + '1'.repeat(15))).toBeNull();
  });

  it('maskPhone: оставляет первые 2 и последние 2 символа', () => {
    expect(maskPhone('+79280000099')).toBe('+7***99');
  });
});
