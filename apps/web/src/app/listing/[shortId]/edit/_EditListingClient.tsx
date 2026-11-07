'use client';

import type { ListingDto } from '@avto05/types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { CreateListingForm } from '@/components/listing/CreateListingForm';
import { ApiError } from '@/lib/api/client';
import { listingsApi } from '@/lib/api/listings';

export function EditListingClient({ shortId, mapsKey = '' }: { shortId: string; mapsKey?: string }) {
  const router = useRouter();
  const [listing, setListing] = useState<ListingDto | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listingsApi
      .get(shortId)
      .then((value) => {
        if (!cancelled) setListing(value);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(`/listing/${shortId}/edit`)}`);
          return;
        }
        setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [router, shortId]);

  if (failed) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center">
        <p className="text-neutral-700">Объявление не найдено или у вас нет доступа.</p>
        <Link
          href="/me/listings"
          className="mt-3 inline-block text-sm font-medium text-theme-blue-700 hover:underline"
        >
          Вернуться к моим объявлениям
        </Link>
      </div>
    );
  }

  if (!listing) {
    return <div className="py-12 text-center text-neutral-500">Загружаем объявление…</div>;
  }

  return <CreateListingForm initialListing={listing} mapsKey={mapsKey} />;
}
