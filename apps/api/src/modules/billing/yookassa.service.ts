import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

export interface YookassaPaymentResult {
  paymentId: string;
  paymentUrl: string;
}

export interface CreatePaymentInput {
  orderId: string;
  amountRub: number;
  description: string;
  returnUrl: string;
}

interface YookassaApiPayment {
  id: string;
  status: 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled';
  paid?: boolean;
  amount: { value: string; currency: string };
  confirmation?: { type: string; confirmation_url?: string };
  metadata?: Record<string, string>;
}

const YOOKASSA_API_BASE = 'https://api.yookassa.ru/v3';

@Injectable()
export class YookassaService {
  private readonly logger = new Logger(YookassaService.name);

  constructor(@Inject(ENV) private readonly env: AppEnv) {}

  isConfigured(): boolean {
    return !!this.env.YOOKASSA_SHOP_ID && !!this.env.YOOKASSA_SECRET_KEY;
  }

  async createPayment(input: CreatePaymentInput): Promise<YookassaPaymentResult> {
    if (!this.isConfigured()) {
      // dev/test fallback: возвращаем синтетический payment-id и сборку
      // паки на /billing/orders/:id/mock-pay (используется UI и тестами).
      return {
        paymentId: `mock_${randomUUID()}`,
        paymentUrl: `${this.env.NEXT_PUBLIC_SITE_URL}/billing/mock-pay/${input.orderId}`,
      };
    }
    const idempotencyKey = randomUUID();
    const body = {
      amount: { value: (input.amountRub / 100).toFixed(2), currency: 'RUB' },
      capture: true,
      description: input.description,
      confirmation: { type: 'redirect', return_url: input.returnUrl },
      metadata: { orderId: input.orderId },
    };
    const auth = Buffer.from(
      `${this.env.YOOKASSA_SHOP_ID}:${this.env.YOOKASSA_SECRET_KEY}`,
    ).toString('base64');
    const res = await fetch(`${YOOKASSA_API_BASE}/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Idempotence-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      this.logger.error(`yookassa createPayment failed: ${res.status} ${text}`);
      throw new Error(`yookassa createPayment failed: ${res.status}`);
    }
    const json = (await res.json()) as YookassaApiPayment;
    const url = json.confirmation?.confirmation_url;
    if (!url) {
      throw new Error('yookassa createPayment: confirmation_url отсутствует.');
    }
    return { paymentId: json.id, paymentUrl: url };
  }

  // ЮKassa поддерживает два режима валидации webhook'а:
  //   (а) IP-allowlist с их сети,
  //   (б) HMAC-подпись на стороне merchant'а (общий секрет YOOKASSA_WEBHOOK_SECRET,
  //       заголовок X-Yookassa-Signature). Мы реализуем (б) как обязательный
  //       уровень на стороне приложения; (а) — задача nginx/инфры (трек ops).
  //
  // Принимаем raw-payload (Buffer/string), считаем HMAC-SHA256 hex и сравниваем
  // в постоянное время. Это совместимо с проверкой, описанной в публичной
  // документации ЮKassa (https://yookassa.ru/developers/using-api/webhooks).
  validateSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean {
    const secret = this.env.YOOKASSA_WEBHOOK_SECRET;
    if (!secret) return false;
    if (!signatureHeader) return false;
    const expected = createHmac('sha256', secret)
      .update(typeof rawBody === 'string' ? rawBody : rawBody)
      .digest('hex');
    const received = signatureHeader.trim().toLowerCase();
    if (received.length !== expected.length) return false;
    try {
      return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
    } catch {
      return false;
    }
  }

  // Парсит payload notification и достаёт из него (paymentId, status, paid).
  parseNotification(payload: { event: string; object: Record<string, unknown> }): {
    paymentId: string | null;
    status: 'succeeded' | 'canceled' | 'pending' | 'unknown';
    orderId: string | null;
  } {
    const obj = payload.object;
    const paymentId = typeof obj.id === 'string' ? obj.id : null;
    const rawStatus = typeof obj.status === 'string' ? obj.status : '';
    const status =
      rawStatus === 'succeeded' || rawStatus === 'canceled' || rawStatus === 'pending'
        ? rawStatus
        : 'unknown';
    const metadata = (obj.metadata ?? {}) as Record<string, unknown>;
    const orderId = typeof metadata.orderId === 'string' ? metadata.orderId : null;
    return { paymentId, status, orderId };
  }
}
