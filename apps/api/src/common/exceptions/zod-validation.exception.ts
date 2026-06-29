import { type ZodError } from 'zod';

export class ZodValidationException extends Error {
  override readonly name = 'ZodValidationException';
  readonly status = 422;
  constructor(readonly zodError: ZodError) {
    super('Validation failed');
  }
}
