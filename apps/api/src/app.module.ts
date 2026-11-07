import { randomUUID } from 'node:crypto';

import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { LoggerModule } from 'nestjs-pino';

import { JwtAuthGuard } from './common/auth/jwt-auth.guard.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { RequestIdInterceptor } from './common/interceptors/request-id.interceptor.js';
import { QueueModule } from './common/queue/queue.module.js';
import { RedisModule } from './common/redis/redis.module.js';
import { AppThrottlerGuard } from './common/throttle/app-throttler.guard.js';
import { AppThrottlerModule } from './common/throttle/throttler.module.js';
import { ConfigModule } from './config/config.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AdminBlacklistModule } from './modules/admin/blacklist/admin-blacklist.module.js';
import { AdminConfigModule } from './modules/admin/config/admin-config.module.js';
import { AdminFraudReportsModule } from './modules/admin/fraud-reports/admin-fraud-reports.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { AntifraudModule } from './modules/antifraud/antifraud.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { CategoryModule } from './modules/category/category.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { ConversationsModule } from './modules/conversations/conversations.module.js';
import { DealersModule } from './modules/dealers/dealers.module.js';
import { DevicesModule } from './modules/devices/devices.module.js';
import { GibddModule } from './modules/gibdd/gibdd.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ListingsModule } from './modules/listings/listings.module.js';
import { MailerModule } from './modules/mailer/mailer.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PartsModule } from './modules/parts/parts.module.js';
import { PrismaModule } from './modules/prisma/prisma.module.js';
import { RecentlyViewedModule } from './modules/recently-viewed/recently-viewed.module.js';
import { ReportModule } from './modules/report/report.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { ReviewsModule } from './modules/reviews/reviews.module.js';
import { StorageModule } from './modules/storage/storage.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { VehicleModule } from './modules/vehicle/vehicle.module.js';
import { VerificationModule } from './modules/verification/verification.module.js';
import { VinModule } from './modules/vin/vin.module.js';
import { VinOcrModule } from './modules/vin-ocr/vin-ocr.module.js';

@Module({
  imports: [
    ConfigModule,
    EventEmitterModule.forRoot({ wildcard: false, delimiter: '.', maxListeners: 20 }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
        genReqId: (req, res) => {
          const incoming =
            (req.headers['x-request-id'] as string | undefined) ?? undefined;
          const id = incoming ?? randomUUID();
          res.setHeader('x-request-id', id);
          return id;
        },
        customProps: (req) => ({ requestId: (req as { id?: string }).id }),
        transport:
          process.env.NODE_ENV === 'production'
            ? undefined
            : {
                target: 'pino-pretty',
                options: { singleLine: true, colorize: true, translateTime: 'SYS:HH:MM:ss' },
              },
        serializers: {
          req: (req: { id?: string; method?: string; url?: string }) => ({
            id: req.id,
            method: req.method,
            url: req.url,
          }),
          res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
        },
      },
    }),
    PrismaModule,
    RedisModule,
    QueueModule,
    AppThrottlerModule,
    StorageModule,
    MailerModule,
    HealthModule,
    AuthModule,
    CatalogModule,
    CategoryModule,
    ListingsModule,
    AdminModule,
    UsersModule,
    VerificationModule,
    ReviewsModule,
    ChatModule,
    ConversationsModule,
    DealersModule,
    BillingModule,
    NotificationsModule,
    DevicesModule,
    AntifraudModule,
    AdminBlacklistModule,
    AdminFraudReportsModule,
    AdminConfigModule,
    VinModule,
    VinOcrModule,
    PartsModule,
    ReportModule,
    ReportsModule,
    GibddModule,
    VehicleModule,
    AnalyticsModule,
    RecentlyViewedModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: RequestIdInterceptor },
    // Порядок важен: JwtAuthGuard ставит request.user, дальше throttler читает userId.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
})
export class AppModule {}
