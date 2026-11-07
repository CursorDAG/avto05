import { randomUUID } from 'node:crypto';

import {
  CaptchaChallengeResponse,
  CaptchaVerifyRequest,
  CaptchaVerifyResponse,
  EmailResendRequest,
  EmailVerifyRequest,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  PasswordChangeRequest,
  PasswordForgotRequest,
  PasswordResetRequest,
  RefreshRequest,
  RefreshResponse,
  RegisterRequest,
  RegisterResponse,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { Public } from '../../common/auth/public.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { Unauthorized } from '../../common/exceptions/http-problem.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

import { toAuthMeDto, toLoginResponseDto } from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { CaptchaService } from './captcha.service.js';
import { clearRefreshCookie, isWebClient, readRefreshCookie, setRefreshCookie } from './cookie.js';

interface RequestCtx {
  ip: string;
  userAgent: string;
  deviceId: string;
}

function buildRefreshContext(req: FastifyRequest): RequestCtx {
  const userAgent = (req.headers['user-agent'] as string | undefined) ?? 'unknown';
  const headerDevice = (req.headers['x-device-id'] as string | undefined)?.slice(0, 64);
  const deviceId = headerDevice && headerDevice.length > 0 ? headerDevice : randomUUID();
  return { ip: req.ip || '0.0.0.0', userAgent, deviceId };
}

@Controller({ path: 'auth' })
export class AuthController {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly auth: AuthService,
    private readonly captcha: CaptchaService,
  ) {}

  @Public()
  @Get('captcha')
  @HttpCode(HttpStatus.OK)
  @Header('cache-control', 'no-store')
  async captchaChallenge(
    @Req() req: FastifyRequest,
  ): Promise<z.infer<typeof CaptchaChallengeResponse>> {
    return this.captcha.issue(req.ip || '0.0.0.0');
  }

  @Public()
  @Post('captcha/verify')
  @HttpCode(HttpStatus.OK)
  @Header('cache-control', 'no-store')
  @UsePipes(new ZodValidationPipe({ schema: CaptchaVerifyRequest }))
  async captchaVerify(
    @Body() body: z.infer<typeof CaptchaVerifyRequest>,
    @Req() req: FastifyRequest,
  ): Promise<z.infer<typeof CaptchaVerifyResponse>> {
    return this.captcha.verify(body.id, body.x, req.ip || '0.0.0.0');
  }

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @UsePipes(new ZodValidationPipe({ schema: RegisterRequest }))
  async register(
    @Body() body: z.infer<typeof RegisterRequest>,
    @Req() req: FastifyRequest,
  ): Promise<z.infer<typeof RegisterResponse>> {
    const ctx = buildRefreshContext(req);
    const result = await this.auth.register(body, ctx);
    return result;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: LoginRequest }))
  async login(
    @Body() body: z.infer<typeof LoginRequest>,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<z.infer<typeof LoginResponse>> {
    const ctx = buildRefreshContext(req);
    const result = await this.auth.login(body, ctx);
    this.attachRefreshCookieIfWeb(req, reply, result.refreshToken);
    return toLoginResponseDto(result);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() rawBody: unknown,
  ): Promise<z.infer<typeof RefreshResponse>> {
    const cookieToken = readRefreshCookie(req);
    let bodyToken: string | undefined;
    if (rawBody && typeof rawBody === 'object') {
      const parsed = RefreshRequest.partial().safeParse(rawBody);
      if (parsed.success) bodyToken = parsed.data.refreshToken;
    }
    const token = cookieToken || bodyToken;
    if (!token) {
      throw Unauthorized('Refresh token missing.', { code: 'refresh_missing' });
    }
    const ctx = buildRefreshContext(req);
    const result = await this.auth.refreshSession(token, ctx);
    this.attachRefreshCookieIfWeb(req, reply, result.refreshToken);
    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      expiresIn: result.expiresIn,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async logout(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() rawBody: unknown,
  ): Promise<{ ok: true }> {
    const cookieToken = readRefreshCookie(req);
    let bodyToken: string | undefined;
    const parsed = LogoutRequest.safeParse(rawBody ?? {});
    if (parsed.success) bodyToken = parsed.data.refreshToken;
    await this.auth.logout(cookieToken || bodyToken);
    clearRefreshCookie(reply, this.env);
    return { ok: true };
  }

  @Public()
  @Post('email/verify')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: EmailVerifyRequest }))
  async emailVerify(@Body() body: z.infer<typeof EmailVerifyRequest>): Promise<{ ok: true }> {
    await this.auth.verifyEmail(body);
    return { ok: true };
  }

  @Public()
  @Post('email/resend')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: EmailResendRequest }))
  async emailResend(
    @Body() body: z.infer<typeof EmailResendRequest>,
    @Req() req: FastifyRequest,
  ): Promise<{ ok: true }> {
    await this.auth.resendEmailVerification(body, buildRefreshContext(req).ip);
    return { ok: true };
  }

  @Post('email/resend-me')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async emailResendMe(@CurrentUser() user: AuthenticatedUser): Promise<{ ok: true }> {
    await this.auth.resendMyEmailVerification(user.id);
    return { ok: true };
  }

  @Public()
  @Post('password/forgot')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: PasswordForgotRequest }))
  async passwordForgot(
    @Body() body: z.infer<typeof PasswordForgotRequest>,
    @Req() req: FastifyRequest,
  ): Promise<{ ok: true }> {
    await this.auth.forgotPassword(body, buildRefreshContext(req).ip);
    return { ok: true };
  }

  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: PasswordResetRequest }))
  async passwordReset(@Body() body: z.infer<typeof PasswordResetRequest>): Promise<{ ok: true }> {
    await this.auth.resetPassword(body);
    return { ok: true };
  }

  @Post('password/change')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @UsePipes(new ZodValidationPipe({ schema: PasswordChangeRequest }))
  async passwordChange(
    @Body() body: z.infer<typeof PasswordChangeRequest>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ ok: true }> {
    await this.auth.changePassword(user.id, body);
    return { ok: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: AuthenticatedUser) {
    const fresh = await this.auth.getMe(user.id);
    return toAuthMeDto(fresh);
  }

  private attachRefreshCookieIfWeb(req: FastifyRequest, reply: FastifyReply, token: string): void {
    if (isWebClient(req, this.env.WEB_ORIGINS)) {
      setRefreshCookie(reply, this.env, token);
    }
  }
}
