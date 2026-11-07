import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { QueueModule } from '../../common/queue/queue.module.js';
import { RedisModule } from '../../common/redis/redis.module.js';
import { ConfigModule, ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { MailerModule } from '../mailer/mailer.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { CaptchaService } from './captcha.service.js';
import { JwtStrategy } from './jwt.strategy.js';
import { MfaController } from './mfa/mfa.controller.js';
import { MfaService } from './mfa/mfa.service.js';
import { MxCheckService } from './mx-check.service.js';
import { PasswordService } from './password.service.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { TokenHasher } from './token-hasher.service.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RedisModule,
    QueueModule,
    MailerModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ENV],
      useFactory: (env: AppEnv) => ({
        secret: env.JWT_SECRET,
        signOptions: {
          expiresIn: env.JWT_ACCESS_TTL as `${number}${'s' | 'm' | 'h' | 'd'}`,
        },
      }),
    }),
  ],
  controllers: [AuthController, MfaController],
  providers: [
    AuthService,
    AuthRateLimiterService,
    PasswordService,
    TokenHasher,
    MfaService,
    CaptchaService,
    MxCheckService,
    RefreshTokenService,
    JwtStrategy,
    JwtAuthGuard,
  ],
  exports: [
    PassportModule,
    JwtModule,
    JwtAuthGuard,
    AuthService,
    AuthRateLimiterService,
    PasswordService,
    TokenHasher,
    MfaService,
    RefreshTokenService,
  ],
})
export class AuthModule {}
