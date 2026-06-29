import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/auth/public.decorator.js';

import { OrdersService } from './orders.service.js';
import { YookassaService } from './yookassa.service.js';

interface RawBodyRequest extends FastifyRequest {
  rawBody?: string;
}

@Controller({ path: 'billing/webhook', version: '1' })
export class WebhookController {
  constructor(
    private readonly yookassa: YookassaService,
    private readonly orders: OrdersService,
  ) {}

  @Public()
  @Post('yookassa')
  @HttpCode(HttpStatus.OK)
  async yookassaWebhook(
    @Req() req: RawBodyRequest,
    @Body() body: unknown,
  ) {
    const rawBody = req.rawBody;
    if (!rawBody) {
      throw new BadRequestException({
        type: 'urn:avto05:webhook:no-raw-body',
        title: 'Bad webhook',
        status: 400,
        detail: 'Сырое тело запроса недоступно. Проверьте конфигурацию parser raw-body.',
      });
    }
    const signatureHeader =
      typeof req.headers['x-yookassa-signature'] === 'string'
        ? (req.headers['x-yookassa-signature'] as string)
        : undefined;
    const signatureValid = this.yookassa.validateSignature(rawBody, signatureHeader);
    if (!signatureValid) {
      // По спеке ЮKassa отклоняем явно — иначе провайдер не пометит доставку.
      throw new UnauthorizedException({
        type: 'urn:avto05:webhook:invalid-signature',
        title: 'Invalid signature',
        status: 401,
      });
    }
    const payload = body as { event?: string; object?: Record<string, unknown> };
    if (!payload?.event || !payload?.object) {
      throw new BadRequestException({
        type: 'urn:avto05:webhook:bad-payload',
        title: 'Bad payload',
        status: 400,
      });
    }
    const parsed = this.yookassa.parseNotification({
      event: payload.event,
      object: payload.object,
    });
    const result = await this.orders.applyWebhook({
      rawPayload: payload,
      orderId: parsed.orderId,
      paymentId: parsed.paymentId,
      status: parsed.status,
      signatureValid,
    });
    return { ok: true, ...result };
  }
}
