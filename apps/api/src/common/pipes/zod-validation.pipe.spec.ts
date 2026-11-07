import type { ArgumentMetadata } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ZodValidationException } from '../exceptions/zod-validation.exception.js';

import { ZodValidationPipe } from './zod-validation.pipe.js';

const schema = z.object({
  limit: z.coerce.number().int().min(1).max(10).default(5),
  q: z.string().min(1).optional(),
});

const pipe = new ZodValidationPipe({ schema });

function meta(type: ArgumentMetadata['type']): ArgumentMetadata {
  return { type, metatype: Object, data: undefined };
}

describe('ZodValidationPipe', () => {
  it('валидирует query: строка приводится к числу', () => {
    const out = pipe.transform({ limit: '7' }, meta('query')) as { limit: number };

    expect(out.limit).toBe(7);
  });

  it('валидирует query: невалидное число → ZodValidationException (422, не 500)', () => {
    expect(() => pipe.transform({ limit: 'abc' }, meta('query'))).toThrow(ZodValidationException);
  });

  it('валидирует body как раньше', () => {
    const out = pipe.transform({ limit: '3' }, meta('body')) as { limit: number };

    expect(out.limit).toBe(3);
  });

  it('не трогает param и custom-параметры', () => {
    const value = { anything: 'raw' };

    expect(pipe.transform(value, meta('param'))).toBe(value);
    expect(pipe.transform(value, meta('custom'))).toBe(value);
  });
});
