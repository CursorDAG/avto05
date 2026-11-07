import {
  Injectable,
  type ArgumentMetadata,
  type PipeTransform,
} from '@nestjs/common';
import { type ZodTypeAny, type ZodError } from 'zod';

import { ZodValidationException } from '../exceptions/zod-validation.exception.js';

export interface ZodPipeOptions {
  schema: ZodTypeAny;
}

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly options: ZodPipeOptions) {}

  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    // @UsePipes на роуте применяет pipe ко всем параметрам контроллера —
    // включая @CurrentUser / @Req / параметры из createParamDecorator.
    // Валидируем body и query (единственные, где приходят "сырые" данные),
    // остальные параметры (param, custom-декораторы) пропускаем без изменений.
    //
    // [query-validation] Раньше query не валидировался вовсе: @Query(pipe)
    // молча пропускал строки, и ?limit=abc доезжал до Prisma → 500, а limit
    // возвращался в ответе строкой. Схемы используют z.coerce для чисел.
    if (metadata.type !== 'body' && metadata.type !== 'query') return value;
    const result = this.options.schema.safeParse(value);
    if (!result.success) {
      throw new ZodValidationException(result.error);
    }
    return result.data;
  }
}

export function zodPipe(schema: ZodTypeAny): ZodValidationPipe {
  return new ZodValidationPipe({ schema });
}

export function flattenZodError(
  err: ZodError,
): Array<{ path: string; code: string; message: string }> {
  return err.issues.map((i) => ({
    path: i.path.join('.'),
    code: i.code,
    message: i.message,
  }));
}
