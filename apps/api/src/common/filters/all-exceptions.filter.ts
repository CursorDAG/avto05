import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { ZodValidationException } from '../exceptions/zod-validation.exception.js';
import { flattenZodError } from '../pipes/zod-validation.pipe.js';

interface ProblemPayload {
  type: string;
  title: string;
  status: number;
  code?: string;
  detail?: string;
  retryAfter?: number;
  instance?: string;
  errors?: Array<{ path: string; code: string; message: string }>;
}

const PROBLEM_BASE = 'https://avto05.ru/errors';

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'error';
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    const payload = this.toProblem(exception, request.url);

    if (payload.status >= 500) {
      this.logger.error(
        { err: exception, url: request.url, status: payload.status },
        payload.title,
      );
    }

    void reply
      .status(payload.status)
      .header('content-type', 'application/problem+json; charset=utf-8');

    if (payload.status === 429) {
      const m = /retry-after=(\d+)s/.exec(payload.detail ?? '');
      const retryAfter = payload.retryAfter ?? (m ? Number(m[1]) : undefined);
      if (retryAfter !== undefined) {
        void reply.header('retry-after', String(retryAfter));
      }
    }

    void reply.send(payload);
  }

  private toProblem(exception: unknown, url: string): ProblemPayload {
    if (exception instanceof ZodValidationException) {
      return {
        type: `${PROBLEM_BASE}/validation`,
        title: 'Validation failed',
        status: 422,
        detail: 'Request payload did not satisfy schema.',
        instance: url,
        errors: flattenZodError(exception.zodError),
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (
        response &&
        typeof response === 'object' &&
        'type' in response &&
        'title' in response &&
        'status' in response
      ) {
        return { ...(response as ProblemPayload), instance: url };
      }
      const title = this.titleFromStatus(status, exception.message);
      const detail =
        typeof response === 'string'
          ? response
          : (response as { message?: string | string[] })?.message
              ? Array.isArray((response as { message: string[] }).message)
                ? (response as { message: string[] }).message.join('; ')
                : String((response as { message: string }).message)
              : exception.message;
      return {
        type: `${PROBLEM_BASE}/${slug(title)}`,
        title,
        status,
        detail,
        instance: url,
      };
    }

    return {
      type: `${PROBLEM_BASE}/internal`,
      title: 'Internal Server Error',
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail:
        process.env.NODE_ENV === 'production'
          ? 'Unexpected error.'
          : exception instanceof Error
            ? exception.message
            : String(exception),
      instance: url,
    };
  }

  private titleFromStatus(status: number, fallback: string): string {
    const map: Record<number, string> = {
      400: 'Bad Request',
      401: 'Unauthorized',
      403: 'Forbidden',
      404: 'Not Found',
      409: 'Conflict',
      422: 'Unprocessable Entity',
      429: 'Too Many Requests',
      500: 'Internal Server Error',
      501: 'Not Implemented',
      503: 'Service Unavailable',
    };
    return map[status] ?? fallback ?? 'Error';
  }
}
