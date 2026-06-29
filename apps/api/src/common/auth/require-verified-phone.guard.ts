import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { VerificationService } from '../../modules/verification/verification.service.js';
import { Forbidden } from '../exceptions/http-problem.js';


interface AuthedRequest {
  user?: { id?: string };
}

// Cross-track guard: используется треком C на /listings/:id/submit и
// /listings/:id (PATCH с phone) после мерджа фазы 1 — оркестратор добавит
// @UseGuards(JwtAuthGuard, RequireVerifiedPhoneGuard) одной строкой.
@Injectable()
export class RequireVerifiedPhoneGuard implements CanActivate {
  constructor(private readonly verification: VerificationService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const userId = req.user?.id;
    if (!userId) {
      throw Forbidden('Требуется аутентификация.', { code: 'unauthorized' });
    }
    const ok = await this.verification.hasVerifiedPhone(userId);
    if (!ok) {
      throw Forbidden('Подтвердите телефон через /verification/phone/start.', {
        code: 'phone_not_verified',
      });
    }
    return true;
  }
}
