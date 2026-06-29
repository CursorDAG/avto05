// [track-K] Имена событий EventEmitter2, которые антифрод подписывается слушать.
// Эмиттер уже настроен в AppModule (EventEmitterModule.forRoot, см. трек G).

export const LISTING_SUBMITTED_EVENT = 'listing.submitted';
export const PHOTO_PROCESSED_EVENT = 'photo.processed';

export interface ListingSubmittedEvent {
  listingId: string;
  authorId: string;
  ip?: string;
  fingerprint?: string;
}

export interface PhotoProcessedEvent {
  photoId: string;
  listingId: string;
  authorId: string;
}
