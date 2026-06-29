import {
  AvatarUploadUrlResponse,
  ChangeEmailRequest,
  ConfirmAvatarRequest,
  ConfirmAvatarResponse,
  ConfirmEmailChangeRequest,
  PrivateUserDto,
  UpdateMeRequest,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Req,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { BadRequest } from '../../common/exceptions/http-problem.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { AuthRateLimiterService } from '../auth/auth-rate-limiter.service.js';

import { AvatarService } from './avatar/avatar.service.js';
import { EmailChangeService } from './email-change.service.js';
import { toUserPrivateDto } from './users.dto.js';
import { UsersService } from './users.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly users: UsersService,
    private readonly avatar: AvatarService,
    private readonly emailChange: EmailChangeService,
    private readonly rateLimiter: AuthRateLimiterService,
  ) {}

  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser): Promise<z.infer<typeof PrivateUserDto>> {
    const fresh = await this.users.getMe(user.id);
    return toUserPrivateDto(this.env, fresh);
  }

  @Patch('me')
  @UsePipes(new ZodValidationPipe({ schema: UpdateMeRequest }))
  async updateMe(
    @Body() body: z.infer<typeof UpdateMeRequest>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<z.infer<typeof PrivateUserDto>> {
    if (body.avatarUrl !== undefined) {
      // Аватар меняется только через /me/avatar/confirm. Это инвариант
      // безопасности: иначе клиент мог бы поставить любой URL в обход S3.
      throw BadRequest('Поле avatarUrl нельзя обновлять напрямую — используйте /me/avatar/*.', {
        code: 'avatar_direct_update_forbidden',
      });
    }
    const fresh = await this.users.updateMe(user.id, body);
    return toUserPrivateDto(this.env, fresh);
  }

  @Post('me/email/change')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: ChangeEmailRequest }))
  async emailChangeRequest(
    @Body() body: z.infer<typeof ChangeEmailRequest>,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ): Promise<{ ok: true }> {
    const ip = (req.ip || '0.0.0.0').toString();
    await this.rateLimiter.assert('email-change', ip, body.newEmail);
    await this.emailChange.request(user.id, body.newEmail, body.currentPassword);
    return { ok: true };
  }

  @Post('me/email/confirm')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: ConfirmEmailChangeRequest }))
  async emailChangeConfirm(
    @Body() body: z.infer<typeof ConfirmEmailChangeRequest>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ ok: true }> {
    await this.emailChange.confirm(user.id, body.token);
    return { ok: true };
  }

  @Post('me/avatar/upload-url')
  @HttpCode(HttpStatus.OK)
  async avatarUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('content-type-target') ctTarget: string | undefined,
    @Headers('content-length-target') clTarget: string | undefined,
    @Req() req: FastifyRequest,
  ): Promise<z.infer<typeof AvatarUploadUrlResponse>> {
    const ip = (req.ip || '0.0.0.0').toString();
    await this.rateLimiter.assert('avatar-upload-url', ip, user.id);
    // Клиент сообщает планируемые ContentType / ContentLength через
    // X-* заголовки. Это нужно, чтобы pre-signed URL соответствовал тому,
    // что POST загрузит — иначе S3 отвергнет PUT с другим Content-Length.
    const contentType = ctTarget ?? 'image/jpeg';
    const lengthRaw = Number(clTarget ?? '0');
    const contentLength = Number.isFinite(lengthRaw) ? lengthRaw : 0;
    return this.avatar.createUploadUrl(user.id, contentType, contentLength);
  }

  @Post('me/avatar/confirm')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: ConfirmAvatarRequest }))
  async avatarConfirm(
    @Body() body: z.infer<typeof ConfirmAvatarRequest>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<z.infer<typeof ConfirmAvatarResponse>> {
    return this.avatar.confirmUpload(user.id, body.fileKey);
  }
}
