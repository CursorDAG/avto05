// [track-K] DeviceFingerprintInterceptor — на каждый аутентифицированный
// запрос читает заголовок X-Device-Fingerprint и асинхронно (fire-and-forget)
// апсёртит DeviceFingerprint. Не блокирует request lifecycle.
// Регистрируется в AntifraudModule как APP_INTERCEPTOR.

import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { Observable } from 'rxjs';

import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';

import {
  DEVICE_FINGERPRINT_HEADER,
  DeviceFingerprintService,
} from './device-fingerprint.service.js';

@Injectable()
export class DeviceFingerprintInterceptor implements NestInterceptor {
  private readonly logger = new Logger(DeviceFingerprintInterceptor.name);

  constructor(private readonly fp: DeviceFingerprintService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx
      .switchToHttp()
      .getRequest<FastifyRequest & { user?: AuthenticatedUser }>();
    const user = req.user;
    const rawFingerprint = (req.headers as Record<string, string | string[] | undefined>)[
      DEVICE_FINGERPRINT_HEADER
    ];
    const ip = req.ip ?? '0.0.0.0';
    if (user?.id && typeof rawFingerprint === 'string') {
      void this.fp
        .track({ userId: user.id, rawFingerprint, ip })
        .catch((err: Error) =>
          this.logger.warn({ err: err.message }, 'fingerprint track failed'),
        );
    }
    return next.handle();
  }
}
