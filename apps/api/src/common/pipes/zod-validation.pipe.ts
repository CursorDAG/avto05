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
    // Schema ожидает body, поэтому валидируем только body, остальные
    // параметры пропускаем без изменений.
    if (metadata.type !== 'body') return value;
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
