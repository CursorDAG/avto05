import {
  NotificationListResponse,
  NotificationPreferenceDto,
  UpdateNotificationPreferenceRequest,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { Public } from '../../common/auth/public.decorator.js';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import { NotificationsService } from './notifications.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get('me/notifications')
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ): Promise<z.infer<typeof NotificationListResponse>> {
    const parsedLimit = limit ? Number.parseInt(limit, 10) : 20;
    const safeLimit = Number.isFinite(parsedLimit) ? parsedLimit : 20;
    const { items, nextCursor } = await this.svc.list(
      user.id,
      cursor || undefined,
      safeLimit,
    );
    return {
      items,
      page: {
        nextCursor,
        limit: safeLimit,
      },
    };
  }

  @Post('me/notifications/read-all')
  @HttpCode(HttpStatus.OK)
  async readAll(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ updated: number }> {
    return this.svc.readAll(user.id);
  }

  @Get('me/notification-preferences')
  async getPreferences(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<z.infer<typeof NotificationPreferenceDto>> {
    return this.svc.getPreferences(user.id);
  }

  @Patch('me/notification-preferences')
  @UsePipes(new ZodValidationPipe({ schema: UpdateNotificationPreferenceRequest }))
  async updatePreferences(
    @Body() body: z.infer<typeof UpdateNotificationPreferenceRequest>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<z.infer<typeof NotificationPreferenceDto>> {
    return this.svc.updatePreferences(user.id, body);
  }

  @Get('notifications/web-push/public-key')
  @Public()
  webPushPublicKey(): { key: string } {
    const key = process.env.VAPID_PUBLIC_KEY || process.env.WEB_PUSH_VAPID_PUBLIC || '';
    return { key };
  }
}
