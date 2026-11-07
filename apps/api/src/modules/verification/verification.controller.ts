import {
  PhoneConfirmRequest,
  PhoneConfirmResponse,
  PhoneResendRequest,
  PhoneResendResponse,
  PhoneStartRequest,
  PhoneStartResponse,
} from '@avto05/validators';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards, UsePipes } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import { VerificationService } from './verification.service.js';

@Controller('verification')
@UseGuards(JwtAuthGuard)
export class VerificationController {
  constructor(private readonly service: VerificationService) {}

  @Get('phone/status')
  async status(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ verified: boolean }> {
    return { verified: await this.service.hasVerifiedPhone(user.id) };
  }

  @Post('phone/start')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: PhoneStartRequest }))
  async start(
    @Body() body: z.infer<typeof PhoneStartRequest>,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ): Promise<z.infer<typeof PhoneStartResponse>> {
    const ip = (req.ip || '0.0.0.0').toString();
    return this.service.start({ userId: user.id, phone: body.phone, listingId: body.listingId, ip });
  }

  @Post('phone/confirm')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: PhoneConfirmRequest }))
  async confirm(
    @Body() body: z.infer<typeof PhoneConfirmRequest>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<z.infer<typeof PhoneConfirmResponse>> {
    return this.service.confirm(user.id, body.requestId, body.code);
  }

  @Post('phone/resend')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: PhoneResendRequest }))
  async resend(
    @Body() body: z.infer<typeof PhoneResendRequest>,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ): Promise<z.infer<typeof PhoneResendResponse>> {
    const ip = (req.ip || '0.0.0.0').toString();
    return this.service.resend(user.id, body.requestId, ip, body.useEmailFallback ?? false);
  }
}
