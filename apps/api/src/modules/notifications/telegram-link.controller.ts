import { TelegramLinkStartResponse } from '@avto05/validators';
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Headers,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { Public } from '../../common/auth/public.decorator.js';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { Forbidden, BadRequest } from '../../common/exceptions/http-problem.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

import { TelegramLinkService } from './telegram-link.service.js';

@Controller('auth/telegram')
export class TelegramLinkController {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly link: TelegramLinkService,
  ) {}

  @Post('start')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async start(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<z.infer<typeof TelegramLinkStartResponse>> {
    const botUsername = process.env.TELEGRAM_BOT_USERNAME || 'avto05_bot';
    const { code, expiresAt } = await this.link.start(user.id);
    return {
      code,
      botUsername,
      deepLink: `https://t.me/${botUsername}?start=${code}`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Server-to-server endpoint для apps/bot-telegram. Защищён shared secret
   * (TELEGRAM_BOT_BACKEND_SECRET) — JWT-аутентификации тут нет, поскольку
   * бот не имеет user-контекста до момента привязки.
   */
  @Post('finish')
  @Public()
  @HttpCode(HttpStatus.OK)
  async finish(
    @Body() body: { code?: unknown; chatId?: unknown },
    @Headers('x-bot-secret') botSecret: string | undefined,
  ): Promise<{ ok: true; userId: string }> {
    const expected = process.env.TELEGRAM_BOT_BACKEND_SECRET || '';
    if (!expected) throw Forbidden('Bot integration disabled');
    if (botSecret !== expected) throw Forbidden('Bad bot secret');
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const chatId = typeof body.chatId === 'string' ? body.chatId : '';
    if (!code || !chatId) throw BadRequest('code and chatId required');
    const { userId } = await this.link.finish(code, chatId);
    void this.env;
    return { ok: true, userId };
  }
}
