// [track-K] Адаптер EventEmitter2 → BullMQ.
// Listings/Photos сервисы эмитят `listing.submitted` / `photo.processed`
// через EventEmitter2 (минимальная правка в их коде, см. // [track-K] блок
// в listings.service.ts и photos.service.ts). Этот listener конвертирует
// in-process события в персистентные BullMQ jobs, чтобы воркер обрабатывал
// их идемпотентно и пережил рестарт API.

import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { AntifraudQueueProducer } from './antifraud-queue.module.js';
import {
  LISTING_SUBMITTED_EVENT,
  PHOTO_PROCESSED_EVENT,
  type ListingSubmittedEvent,
  type PhotoProcessedEvent,
} from './antifraud.events.js';

@Injectable()
export class AntifraudEventListener {
  private readonly logger = new Logger(AntifraudEventListener.name);

  constructor(private readonly producer: AntifraudQueueProducer) {}

  @OnEvent(LISTING_SUBMITTED_EVENT)
  async onListingSubmitted(event: ListingSubmittedEvent): Promise<void> {
    this.logger.debug({ listingId: event.listingId }, 'antifraud: listing submitted');
    await Promise.all([
      this.producer.enqueueText({ listingId: event.listingId }),
      this.producer.enqueueScoring({
        listingId: event.listingId,
        authorId: event.authorId,
        ip: event.ip,
        fingerprint: event.fingerprint,
      }),
    ]);
  }

  @OnEvent(PHOTO_PROCESSED_EVENT)
  async onPhotoProcessed(event: PhotoProcessedEvent): Promise<void> {
    this.logger.debug({ photoId: event.photoId }, 'antifraud: photo processed');
    await this.producer.enqueuePhash({
      photoId: event.photoId,
      listingId: event.listingId,
    });
  }
}
