import { Injectable, type NestInterceptor, type CallHandler, type ExecutionContext } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { type Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

export const REQUEST_ID_HEADER = 'x-request-id';

@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<FastifyRequest & { id?: string }>();
    const reply = http.getResponse<FastifyReply>();

    const id = (req.headers[REQUEST_ID_HEADER] as string | undefined) ?? req.id;
    if (id) {
      void reply.header(REQUEST_ID_HEADER, id);
    }

    return next.handle().pipe(tap(() => undefined));
  }
}
