'use client';

// [track-W13] Клиентский диспетчер: шаг 0 (выбор kind) → форма авто или запчасти.
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { CreateListingForm } from '@/components/listing/CreateListingForm';
import { CreatePartListingForm } from '@/components/listing/CreatePartListingForm';
import { KindSelector, type ListingKindOption } from '@/components/parts';

export interface NewListingClientProps {
  initialKind: ListingKindOption;
  mapsKey?: string;
}

export function NewListingClient({ initialKind, mapsKey = '' }: NewListingClientProps) {
  const router = useRouter();
  const params = useSearchParams();
  const [kind, setKind] = useState<ListingKindOption | null>(
    initialKind === 'VEHICLE' && !params?.get('kind') ? null : initialKind,
  );

  function handleKind(next: ListingKindOption): void {
    setKind(next);
    const search = new URLSearchParams(params?.toString() ?? '');
    if (next === 'VEHICLE') search.delete('kind');
    else search.set('kind', next.toLowerCase());
    router.replace(`/listing/new${search.toString() ? `?${search.toString()}` : ''}`, {
      scroll: false,
    });
  }

  if (kind === null) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-md">
        <KindSelector value="VEHICLE" onChange={handleKind} />
      </div>
    );
  }

  if (kind === 'VEHICLE') {
    return (
      <div className="flex flex-col gap-4">
        <KindSelector value={kind} onChange={handleKind} className="rounded-lg border border-neutral-200 bg-white p-4" />
        <CreateListingForm mapsKey={mapsKey} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <KindSelector value={kind} onChange={handleKind} className="rounded-lg border border-neutral-200 bg-white p-4" />
      <CreatePartListingForm initialKind={kind} onCancel={() => handleKind('VEHICLE')} />
    </div>
  );
}
