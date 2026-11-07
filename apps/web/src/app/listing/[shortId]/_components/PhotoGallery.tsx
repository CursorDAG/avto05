'use client';

import { ChevronLeft, ChevronRight, Car, X, Maximize2 } from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import { SmartPhoto } from '@/components/listing/SmartPhoto';

interface Photo {
  id: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
}

interface PhotoGalleryProps {
  photos: Photo[];
  title: string;
}

/**
 * В карточке объявления worker отдаёт card-вариант (640px), а в галерее нужен
 * full (1920px). Старые записи уже содержат full-вариант рядом с card.
 */
function fullSizeUrl(url: string): string {
  return url.replace(/\/card\.(avif|webp|jpe?g)(\?.*)?$/i, '/full.$1$2');
}

export function PhotoGallery({ photos, title }: PhotoGalleryProps) {
  const t = useTranslations('listing.detail');
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const total = photos.length;

  const next = useCallback(() => {
    if (total === 0) return;
    setActiveIdx((i) => (i + 1) % total);
  }, [total]);

  const prev = useCallback(() => {
    if (total === 0) return;
    setActiveIdx((i) => (i - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    if (!lightboxOpen) return;
    function onKey(ev: KeyboardEvent) {
      if (ev.key === 'Escape') setLightboxOpen(false);
      else if (ev.key === 'ArrowRight') next();
      else if (ev.key === 'ArrowLeft') prev();
    }
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxOpen, next, prev]);

  const onTouchStart = (ev: React.TouchEvent): void => {
    touchStartXRef.current = ev.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (ev: React.TouchEvent): void => {
    const start = touchStartXRef.current;
    touchStartXRef.current = null;
    if (start == null) return;
    const end = ev.changedTouches[0]?.clientX ?? start;
    const dx = end - start;
    if (Math.abs(dx) > 40) {
      if (dx < 0) next();
      else prev();
    }
  };

  if (total === 0) {
    return (
      <div className="flex aspect-[4/3] w-full lg:aspect-video items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-neutral-50 text-neutral-400">
        <div className="flex flex-col items-center gap-2">
          <Car className="h-12 w-12" aria-hidden />
          <span className="text-sm">{t('noPhoto')}</span>
        </div>
      </div>
    );
  }

  const active = photos[activeIdx]!;
  const activeUrl = fullSizeUrl(active.url);

  return (
    <div className="flex flex-col gap-3">
      <div
        className="group relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-neutral-100"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <SmartPhoto
          src={activeUrl}
          alt={`${t('gallery.thumb', { index: activeIdx + 1 })} — ${title}`}
          sizes="(max-width: 1024px) 100vw, 66vw"
          backdropSrc={active.thumbUrl}
          priority
          className="absolute inset-0"
          imageClassName="ring-1 ring-black/5"
        />
        <button
          type="button"
          className="absolute inset-0 z-10 h-full w-full cursor-zoom-in"
          onClick={() => setLightboxOpen(true)}
          aria-label={t('gallery.openLightbox')}
        />
        <span className="pointer-events-none absolute right-3 top-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
          <Maximize2 className="h-4 w-4" aria-hidden />
          {t('photoCounter', { current: activeIdx + 1, total })}
        </span>

        {total > 1 ? (
          <>
            <button
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                prev();
              }}
              className="absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/85 p-2 text-neutral-700 shadow-md transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              aria-label={t('gallery.prev')}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                next();
              }}
              className="absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/85 p-2 text-neutral-700 shadow-md transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              aria-label={t('gallery.next')}
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      {total > 1 ? (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
          {photos.map((photo, idx) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={t('gallery.thumb', { index: idx + 1 })}
              aria-current={idx === activeIdx}
              className={`relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-md border-2 bg-neutral-100 transition sm:w-24 ${
                idx === activeIdx
                  ? 'border-brand-red-500'
                  : 'border-transparent hover:border-neutral-300'
              }`}
            >
              <SmartPhoto src={photo.thumbUrl} alt="" sizes="96px" fit="contain" />
            </button>
          ))}
        </div>
      ) : null}

      {lightboxOpen ? (
        <dialog
          open
          className="fixed inset-0 z-50 m-0 flex h-full w-full max-w-none items-center justify-center border-0 bg-black/90 p-0"
          aria-modal="true"
          aria-label={t('gallery.openLightbox')}
          tabIndex={-1}
          onKeyDown={(ev) => {
            if (ev.key === 'Escape') setLightboxOpen(false);
          }}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={t('gallery.close')}
          >
            <X className="h-6 w-6" aria-hidden />
          </button>
          <span className="absolute left-4 top-4 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-white">
            {t('photoCounter', { current: activeIdx + 1, total })}
          </span>
          <div className="relative h-full max-h-[90vh] w-full max-w-6xl">
            <Image
              src={activeUrl}
              alt={`${t('gallery.thumb', { index: activeIdx + 1 })} — ${title}`}
              fill
              sizes="100vw"
              className="object-contain"
              priority
            />
            {total > 1 ? (
              <>
                <button
                  type="button"
                  onClick={prev}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/15 p-3 text-white transition hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  aria-label={t('gallery.prev')}
                >
                  <ChevronLeft className="h-6 w-6" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={next}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/15 p-3 text-white transition hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  aria-label={t('gallery.next')}
                >
                  <ChevronRight className="h-6 w-6" aria-hidden />
                </button>
              </>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
