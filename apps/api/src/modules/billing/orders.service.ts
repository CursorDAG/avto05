import type { Order, Prisma, Tariff } from '@avto05/db';
import { NOTIFICATION_DOMAIN_EVENT, type NotificationDomainEvent } from '@avto05/validators';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PostHogService } from '../analytics/posthog.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

import { BillingEventsService } from './billing-events.service.js';
import {
  BILLING_PROVIDER,
  WEBHOOK_IDEMPOTENCY_TTL_SECONDS,
} from './billing.constants.js';
import { TariffsService } from './tariffs.service.js';
import { YookassaService } from './yookassa.service.js';

export interface CreateOrderInput {
  userId: string;
  tariffCode: string;
  listingId?: string | undefined;
}

export interface CreateOrderResult {
  orderId: string;
  paymentUrl: string;
}

const ORDER_LIST_LIMIT_DEFAULT = 20;
const ORDER_LIST_LIMIT_MAX = 100;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tariffs: TariffsService,
    private readonly yookassa: YookassaService,
    private readonly events: BillingEventsService,
    private readonly eventBus: EventEmitter2,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: AppEnv,
    private readonly analytics: PostHogService,
  ) {}

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const tariff = await this.tariffs.getByCodeOrThrow(input.tariffCode);
    const features = this.tariffs.features(tariff);

    if (features.kind !== 'DEALER' && !input.listingId) {
      // Для продвижения требуется привязка к Listing.
      throw new BadRequestException({
        type: 'urn:avto05:order:listing-required',
        title: 'listingId required',
        status: 400,
        detail: 'Тариф продвижения требует listingId.',
      });
    }
    if (features.kind === 'DEALER' && input.listingId) {
      throw new BadRequestException({
        type: 'urn:avto05:order:listing-not-allowed',
        title: 'listingId not allowed',
        status: 400,
        detail: 'Дилерский пакет не привязывается к одному объявлению.',
      });
    }

    if (input.listingId) {
      const listing = await this.prisma.listing.findUnique({
        where: { id: input.listingId },
        select: { id: true, authorId: true, deletedAt: true },
      });
      if (!listing || listing.deletedAt) {
        throw new NotFoundException({
          type: 'urn:avto05:listing:not-found',
          title: 'Listing not found',
          status: 404,
        });
      }
      if (listing.authorId !== input.userId) {
        throw new ForbiddenException({
          type: 'urn:avto05:listing:not-owner',
          title: 'Forbidden',
          status: 403,
          detail: 'Можно продвигать только свои объявления.',
        });
      }
    }

    if (features.kind === 'DEALER') {
      const user = await this.prisma.user.findUnique({
        where: { id: input.userId },
        select: { isDealer: true },
      });
      if (!user?.isDealer) {
        throw new ForbiddenException({
          type: 'urn:avto05:dealer:required',
          title: 'Dealer required',
          status: 403,
          detail: 'Дилерские пакеты доступны только пользователям-дилерам.',
        });
      }
    }

    const order = await this.prisma.$transaction(async (tx) => {
      return tx.order.create({
        data: {
          userId: input.userId,
          tariffId: tariff.id,
          listingId: input.listingId ?? null,
          amountRub: tariff.priceRub,
          status: 'PENDING',
          provider: BILLING_PROVIDER,
        },
      });
    });

    const payment = await this.yookassa.createPayment({
      orderId: order.id,
      amountRub: tariff.priceRub,
      description: `Avto05.ru — ${tariff.name}`,
      returnUrl: `${this.env.NEXT_PUBLIC_SITE_URL}/me/orders`,
    });

    await this.prisma.order.update({
      where: { id: order.id },
      data: { providerId: payment.paymentId },
    });

    this.analytics.capture({
      distinctId: input.userId,
      event: 'billing.order.created',
      properties: {
        orderId: order.id,
        userId: input.userId,
        tier: tariff.code,
        amountKopecks: tariff.priceRub * 100,
      },
    });

    return { orderId: order.id, paymentUrl: payment.paymentUrl };
  }

  async listForUser(
    userId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: OrderWithTariff[]; nextCursor: string | null }> {
    const take = Math.min(Math.max(limit ?? ORDER_LIST_LIMIT_DEFAULT, 1), ORDER_LIST_LIMIT_MAX);
    const where: Prisma.OrderWhereInput = { userId };
    const orders = await this.prisma.order.findMany({
      where,
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { tariff: true },
    });
    const hasMore = orders.length > take;
    const items = (hasMore ? orders.slice(0, take) : orders) as OrderWithTariff[];
    const nextCursor = hasMore ? items[items.length - 1]!.id : null;
    return { items, nextCursor };
  }

  async getForUser(userId: string, orderId: string): Promise<OrderWithTariff> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { tariff: true },
    });
    if (!order || order.userId !== userId) {
      throw new NotFoundException({
        type: 'urn:avto05:order:not-found',
        title: 'Order not found',
        status: 404,
      });
    }
    return order as OrderWithTariff;
  }

  // Применяет webhook ЮKassa: переводит Order в PAID/FAILED, пишет PaymentEvent,
  // эмитит события. Идемпотентен: повторный вызов с тем же paymentId/событием
  // не приводит к повторным эффектам и возвращает текущее состояние.
  async applyWebhook(input: {
    rawPayload: unknown;
    orderId: string | null;
    paymentId: string | null;
    status: 'succeeded' | 'canceled' | 'pending' | 'unknown';
    signatureValid: boolean;
  }): Promise<{ orderId: string | null; status: string }> {
    if (!input.paymentId) {
      throw new BadRequestException({
        type: 'urn:avto05:webhook:no-payment-id',
        title: 'Bad webhook',
        status: 400,
      });
    }

    // Идемпотентность: блокируем повторную обработку того же paymentId.
    const idemKey = `billing:webhook:yookassa:${input.paymentId}:${input.status}`;
    const acquired = await this.redis.set(
      idemKey,
      '1',
      'EX',
      WEBHOOK_IDEMPOTENCY_TTL_SECONDS,
      'NX',
    );
    if (acquired !== 'OK') {
      this.logger.log(`webhook idempotent skip paymentId=${input.paymentId} status=${input.status}`);
      return { orderId: input.orderId, status: 'duplicate' };
    }

    const order = await this.findOrderByPaymentId(input.paymentId, input.orderId);
    if (!order) {
      this.logger.warn(`webhook order not found paymentId=${input.paymentId}`);
      return { orderId: null, status: 'order-not-found' };
    }

    if (input.status !== 'succeeded' && input.status !== 'canceled') {
      // pending / unknown — пишем событие, но Order не трогаем.
      await this.prisma.paymentEvent.create({
        data: {
          orderId: order.id,
          rawPayload: serializeJson(input.rawPayload),
          signatureValid: input.signatureValid,
        },
      });
      return { orderId: order.id, status: input.status };
    }

    if (order.status === 'PAID' || order.status === 'FAILED' || order.status === 'REFUNDED') {
      // Уже терминальный — только событие.
      await this.prisma.paymentEvent.create({
        data: {
          orderId: order.id,
          rawPayload: serializeJson(input.rawPayload),
          signatureValid: input.signatureValid,
        },
      });
      return { orderId: order.id, status: 'already-final' };
    }

    const nextStatus = input.status === 'succeeded' ? 'PAID' : 'FAILED';

    const updated = await this.prisma.$transaction(async (tx) => {
      const o = await tx.order.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          paidAt: nextStatus === 'PAID' ? new Date() : null,
        },
        include: { tariff: true },
      });
      await tx.paymentEvent.create({
        data: {
          orderId: o.id,
          rawPayload: serializeJson(input.rawPayload),
          signatureValid: input.signatureValid,
        },
      });
      return o;
    });

    if (nextStatus === 'PAID') {
      await this.events.enqueuePaymentApplied(updated.id);
      const successEvent: NotificationDomainEvent = {
        type: 'billing.payment-success',
        payload: {
          orderId: updated.id,
          userId: updated.userId,
          amountRub: updated.amountRub,
          tariffCode: (updated as OrderWithTariff).tariff.code,
        },
      };
      this.eventBus.emit(NOTIFICATION_DOMAIN_EVENT, successEvent);
      this.analytics.capture({
        distinctId: updated.userId,
        event: 'billing.order.paid',
        properties: {
          orderId: updated.id,
          userId: updated.userId,
          tier: (updated as OrderWithTariff).tariff.code,
          amountKopecks: updated.amountRub * 100,
        },
      });
    } else {
      const failedEvent: NotificationDomainEvent = {
        type: 'billing.payment-failed',
        payload: {
          orderId: updated.id,
          userId: updated.userId,
          reason: 'yookassa:canceled',
        },
      };
      this.eventBus.emit(NOTIFICATION_DOMAIN_EVENT, failedEvent);
      this.analytics.capture({
        distinctId: updated.userId,
        event: 'billing.order.failed',
        properties: {
          orderId: updated.id,
          userId: updated.userId,
          reason: 'yookassa:canceled',
        },
      });
    }

    return { orderId: updated.id, status: nextStatus };
  }

  private async findOrderByPaymentId(paymentId: string, fallbackId: string | null) {
    const byPayment = await this.prisma.order.findFirst({
      where: { providerId: paymentId },
      include: { tariff: true },
    });
    if (byPayment) return byPayment as OrderWithTariff;
    if (!fallbackId) return null;
    const byId = await this.prisma.order.findUnique({
      where: { id: fallbackId },
      include: { tariff: true },
    });
    return (byId as OrderWithTariff | null) ?? null;
  }
}

export type OrderWithTariff = Order & { tariff: Tariff };

function serializeJson(value: unknown): Prisma.InputJsonValue {
  // Гарантируем, что в Json-поле не попадёт undefined/функции.
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}
