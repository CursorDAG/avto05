import type { UserRole } from '@avto05/db';
import { Inject, Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';


import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

interface AccessJwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  emailVerifiedAt: string | null;
  typ: 'access';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(@Inject(ENV) env: AppEnv) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env.JWT_SECRET,
    });
  }

  validate(payload: AccessJwtPayload): AuthenticatedUser {
    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      emailVerifiedAt: payload.emailVerifiedAt,
    };
  }
}
