import { HttpException, HttpStatus } from '@nestjs/common';

interface ProblemDetails {
  code?: string;
  detail?: string;
  /** Секунды до повтора для 429: заголовок Retry-After не виден кросс-доменному JS без expose-headers. */
  retryAfter?: number;
  errors?: Array<{ path: string; code: string; message: string }>;
}

interface ProblemResponse extends ProblemDetails {
  type: string;
  title: string;
  status: number;
}

const TYPE_BASE = 'https://avto05.ru/errors/';

function problem(status: number, title: string, slug: string, details?: ProblemDetails): ProblemResponse {
  return {
    type: `${TYPE_BASE}${slug}`,
    title,
    status,
    ...details,
  };
}

export const BadRequest = (title: string, details?: ProblemDetails): HttpException =>
  new HttpException(problem(HttpStatus.BAD_REQUEST, title, 'bad-request', details), HttpStatus.BAD_REQUEST);

export const Unauthorized = (title = 'Unauthorized', details?: ProblemDetails): HttpException =>
  new HttpException(problem(HttpStatus.UNAUTHORIZED, title, 'unauthorized', details), HttpStatus.UNAUTHORIZED);

export const Forbidden = (title = 'Forbidden', details?: ProblemDetails): HttpException =>
  new HttpException(problem(HttpStatus.FORBIDDEN, title, 'forbidden', details), HttpStatus.FORBIDDEN);

export const NotFound = (title = 'Not found', details?: ProblemDetails): HttpException =>
  new HttpException(problem(HttpStatus.NOT_FOUND, title, 'not-found', details), HttpStatus.NOT_FOUND);

export const Conflict = (title: string, details?: ProblemDetails): HttpException =>
  new HttpException(problem(HttpStatus.CONFLICT, title, 'conflict', details), HttpStatus.CONFLICT);

export const TooManyRequests = (title = 'Too many requests', details?: ProblemDetails): HttpException =>
  new HttpException(
    problem(HttpStatus.TOO_MANY_REQUESTS, title, 'rate-limit', details),
    HttpStatus.TOO_MANY_REQUESTS,
  );

export const Validation = (title: string, errors: ProblemDetails['errors']): HttpException =>
  new HttpException(problem(HttpStatus.UNPROCESSABLE_ENTITY, title, 'validation', { errors }), HttpStatus.UNPROCESSABLE_ENTITY);

export const ServiceUnavailable = (title: string, details?: ProblemDetails): HttpException =>
  new HttpException(
    problem(HttpStatus.SERVICE_UNAVAILABLE, title, 'service-unavailable', details),
    HttpStatus.SERVICE_UNAVAILABLE,
  );
