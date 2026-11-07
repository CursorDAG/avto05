import type { Metadata } from 'next';

import { EditListingClient } from './_EditListingClient';

export const metadata: Metadata = {
  title: 'Редактирование объявления',
  robots: { index: false, follow: false },
};

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ shortId: string }>;
}) {
  const { shortId } = await params;
  // Runtime-env: пустой ключ скрывает выбор точки, поле адреса работает всегда.
  const mapsKey = process.env.YANDEX_MAPS_API_KEY?.trim() ?? '';
  return (
    <div className="container-content py-8 lg:py-12">
      <div className="mx-auto w-full max-w-2xl">
        <EditListingClient shortId={shortId} mapsKey={mapsKey} />
      </div>
    </div>
  );
}
