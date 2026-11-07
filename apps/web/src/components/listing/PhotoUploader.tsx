'use client';

import type { ListingPhotoDto } from '@avto05/types';
import { ImagePlus, Trash2, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

export interface PhotoUploaderProps {
  files: File[];
  onChange: (files: File[]) => void;
  existing?: ListingPhotoDto[];
  onRemoveExisting?: (photoId: string) => void;
  error?: string;
  max?: number;
}

export function PhotoUploader({
  files,
  onChange,
  existing = [],
  onRemoveExisting,
  error,
  max = 10,
}: PhotoUploaderProps) {
  const t = useTranslations('listing.create.photos');
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  function addFiles(list: FileList | null): void {
    if (!list) return;
    setLocalError(null);
    const next = [...files];
    for (const file of Array.from(list)) {
      if (!ALLOWED.has(file.type.toLowerCase())) {
        setLocalError(t('unsupported'));
        continue;
      }
      if (file.size > MAX_BYTES) {
        setLocalError(t('tooLarge'));
        continue;
      }
      if (next.length >= max) {
        setLocalError(t('max', { max }));
        break;
      }
      next.push(file);
    }
    onChange(next.slice(0, max));
    if (inputRef.current) inputRef.current.value = '';
  }

  function removeFile(index: number): void {
    onChange(files.filter((_, i) => i !== index));
  }

  function makeCover(index: number): void {
    if (index === 0) return;
    const next = files.slice();
    const [file] = next.splice(index, 1);
    if (file) next.unshift(file);
    onChange(next);
  }

  const total = existing.length + files.length;

  return (
    <div className="flex flex-col gap-3" data-testid="photo-uploader">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {existing.map((photo) => (
          <div
            key={photo.id}
            className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.thumbUrl || photo.url} alt="" className="h-full w-full object-cover" />
            {onRemoveExisting ? (
              <button
                type="button"
                onClick={() => onRemoveExisting(photo.id)}
                aria-label={t('remove')}
                className="absolute right-1.5 top-1.5 rounded-full bg-neutral-900/70 p-1.5 text-white transition-colors hover:bg-danger-600"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
          </div>
        ))}

        {files.map((file, index) => (
          <div
            key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
            className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100"
          >
            {previews[index] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previews[index]} alt="" className="h-full w-full object-cover" />
            ) : null}
            {index === 0 ? (
              <span className="absolute left-1.5 top-1.5 rounded bg-theme-blue-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                {t('cover')}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => makeCover(index)}
                aria-label={t('makeCover')}
                className="absolute left-1.5 top-1.5 rounded-full bg-neutral-900/70 p-1.5 text-white transition-colors hover:bg-theme-blue-700"
              >
                <Star className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => removeFile(index)}
              aria-label={t('remove')}
              className="absolute right-1.5 top-1.5 rounded-full bg-neutral-900/70 p-1.5 text-white transition-colors hover:bg-danger-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}

        {total < max ? (
          <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-neutral-200 bg-white text-neutral-500 transition-colors hover:border-theme-blue-300 hover:bg-theme-blue-50/40 hover:text-theme-blue-700">
            <ImagePlus className="h-6 w-6" aria-hidden />
            <span className="px-2 text-center text-xs font-medium">{t('add')}</span>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              multiple
              className="sr-only"
              onChange={(event) => addFiles(event.target.files)}
            />
          </label>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
        <span>{t('hint', { count: total, max })}</span>
        {error || localError ? <span className="text-danger">{localError ?? error}</span> : null}
      </div>
    </div>
  );
}
