import { describe, expect, it } from 'vitest';

import { parseCsv } from '../csv.js';

describe('parseCsv', () => {
  it('parses simple csv', () => {
    const r = parseCsv('a,b,c\n1,2,3\n4,5,6\n');
    expect(r.headers).toEqual(['a', 'b', 'c']);
    expect(r.rows).toEqual([
      { a: '1', b: '2', c: '3' },
      { a: '4', b: '5', c: '6' },
    ]);
  });

  it('handles quoted fields with commas and quotes', () => {
    const r = parseCsv('a,b\n"x, y","quote ""inside"""\n');
    expect(r.rows[0]?.a).toBe('x, y');
    expect(r.rows[0]?.b).toBe('quote "inside"');
  });

  it('skips empty lines', () => {
    const r = parseCsv('a,b\n\n1,2\n\n');
    expect(r.rows).toEqual([{ a: '1', b: '2' }]);
  });

  it('handles CRLF and missing trailing newline', () => {
    const r = parseCsv('a,b\r\n1,2');
    expect(r.rows).toEqual([{ a: '1', b: '2' }]);
  });
});
