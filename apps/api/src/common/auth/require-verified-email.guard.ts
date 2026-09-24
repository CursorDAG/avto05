import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { PrismaService } from '../../modules/prisma/prisma.service.js';
import { Forbidden } from '../exceptions/http-problem.js';

interface AuthedRequest {
  user?: { emailVerifiedAt?: string | null };
}

@Injectable()
export class RequireVerifiedEmailGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const userId = (req.user as { id?: string } | undefined)?.id;
    const user = userId
      ? await this.prisma.user.findUnique({
          where: { id: userId },
          select: { emailVerifiedAt: true },
        })
      : null;
    if (!user?.emailVerifiedAt) {
      throw Forbidden('Подтвердите email перед публикацией объявления.', {
        code: 'email_not_verified',
      });
    }
    return true;
  }
}
