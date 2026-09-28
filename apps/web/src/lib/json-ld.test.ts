import { describe, expect, it } from 'vitest';

import { serializeJsonLd } from './json-ld';

const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

describe('serializeJsonLd', () => {
  it('не даёт тексту объявления закрыть <script>', () => {
    const out = serializeJsonLd({ description: '</script><img src=x onerror=alert(1)>' });

    expect(out).not.toContain('</script>');
    expect(out).not.toContain('<');
  });

  it('остаётся валидным JSON с исходными значениями', () => {
    const data = {
      name: 'Lada <Vesta>',
      text: `строка${LINE_SEPARATOR}перенос${PARAGRAPH_SEPARATOR}`,
      price: 900000,
    };
    const out = serializeJsonLd(data);

    expect(out).not.toContain(LINE_SEPARATOR);
    expect(out).not.toContain(PARAGRAPH_SEPARATOR);
    expect(JSON.parse(out)).toEqual(data);
  });
});
