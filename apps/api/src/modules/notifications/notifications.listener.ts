// [phase-2.5 #3] Единый подписчик на in-process domain-bus
// `notification.event`. Маппит payload → NotificationEvent через mappers и
// публикует в BullMQ `notifications.events` через NotificationProducer.
//
// Producer'ы (треки G/I/J и listings) шлют:
//   eventEmitter.emit('notification.event', { type, payload });
//
// Один входной канал, четыре варианта payload'а (discriminated union):
//   - chat.message.created  →  NEW_MESSAGE
//   - review.created        →  NEW_REVIEW
//   - billing.payment-success → PAYMENT_SUCCESS
//   - billing.payment-failed  → ORDER_FAILED

import { NOTIFICATION_DOMAIN_EVENT, type NotificationDomainEvent } from '@avto05/validators';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import {
  mapChatMessageToNotification,
  mapNewReviewToNotification,
  mapPaymentFailedToNotification,
  mapPaymentSuccessToNotification,
} from './mappers.js';
import { NotificationProducer } from './notification-queues.module.js';

@Injectable()
export class NotificationsListener {
  private readonly logger = new Logger(NotificationsListener.name);

  constructor(private readonly producer: NotificationProducer) {}

  @OnEvent(NOTIFICATION_DOMAIN_EVENT)
  async handle(event: NotificationDomainEvent): Promise<void> {
    switch (event.type) {
      case 'chat.message.created': {
        await this.producer.publish(mapChatMessageToNotification(event.payload));
        this.logger.debug(`notification.event chat.message.created msg=${event.payload.messageId}`);
        return;
      }
      case 'review.created': {
        await this.producer.publish(mapNewReviewToNotification(event.payload));
        this.logger.debug(`notification.event review.created reviewId=${event.payload.reviewId}`);
        return;
      }
      case 'billing.payment-success': {
        await this.producer.publish(mapPaymentSuccessToNotification(event.payload));
        this.logger.debug(`notification.event billing.payment-success orderId=${event.payload.orderId}`);
        return;
      }
      case 'billing.payment-failed': {
        await this.producer.publish(mapPaymentFailedToNotification(event.payload));
        this.logger.debug(`notification.event billing.payment-failed orderId=${event.payload.orderId}`);
        return;
      }
    }
  }
}
