import { Module } from '@nestjs/common';

import { ConfigModule } from '../../config/config.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { NotificationQueuesModule } from './notification-queues.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsInlineHost } from './notifications.inline-host.js';
import { NotificationsListener } from './notifications.listener.js';
import { NotificationsService } from './notifications.service.js';
import { TelegramLinkController } from './telegram-link.controller.js';
import { TelegramLinkService } from './telegram-link.service.js';

@Module({
  imports: [ConfigModule, PrismaModule, NotificationQueuesModule],
  controllers: [NotificationsController, TelegramLinkController],
  providers: [
    NotificationsService,
    TelegramLinkService,
    NotificationsInlineHost,
    NotificationsListener,
  ],
  exports: [NotificationsService, NotificationQueuesModule],
})
export class NotificationsModule {}
