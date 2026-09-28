import Link from 'next/link';

import { apiFetchJson } from '@/lib/api-client';

interface DealerListItem {
  userId: string;
  name: string;
  avatarUrl: string | null;
  type: 'DEALERSHIP' | 'DISMANTLING' | 'PARTS_SHOP' | 'SERVICE_STATION';
  companyName: string;
  region: string | null;
  city: string | null;
  regionId: string | null;
  listingsCount: number;
  createdAt: string;
}

interface DealersResponse {
  items: DealerListItem[];
  page: { nextCursor: string | null; limit: number };
}

const TYPE_LABELS: Record<DealerListItem['type'], string> = {
  DEALERSHIP: 'Автосалон',
  DISMANTLING: 'Авторазборка',
  PARTS_SHOP: 'Магазин запчастей',
  SERVICE_STATION: 'СТО',
};

const TYPES: Array<{ value: '' | DealerListItem['type']; label: string }> = [
  { value: '', label: 'Все типы' },
  { value: 'DEALERSHIP', label: TYPE_LABELS.DEALERSHIP },
  { value: 'DISMANTLING', label: TYPE_LABELS.DISMANTLING },
  { value: 'PARTS_SHOP', label: TYPE_LABELS.PARTS_SHOP },
  { value: 'SERVICE_STATION', label: TYPE_LABELS.SERVICE_STATION },
];

async function fetchDealers(type: string | undefined): Promise<DealersResponse> {
  const params = new URLSearchParams({ limit: '100' });
  if (type) params.set('type', type);
  try {
    return await apiFetchJson<DealersResponse>(`/dealers?${params.toString()}`, {
      cache: 'no-store',
    });
  } catch {
    return { items: [], page: { nextCursor: null, limit: 100 } };
  }
}

export default async function DealersAdminPage(props: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await props.searchParams;
  const validType = TYPES.some((t) => t.value === type) && type !== '' ? type : undefined;
  const dealers = await fetchDealers(validType);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-2xl font-bold text-neutral-900">Дилеры</h2>

      <form className="flex items-center gap-3" action="/dealers" method="GET">
        <label className="flex items-center gap-2 text-sm text-neutral-700">
          <span>Тип дилера</span>
          <select
            name="type"
            defaultValue={validType ?? ''}
            className="rounded-sm border border-neutral-300 bg-white px-2 py-1 text-sm"
            data-testid="admin-dealer-type-filter"
          >
            {TYPES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-sm bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Применить
        </button>
      </form>

      {dealers.items.length === 0 ? (
        <p className="rounded-sm border border-dashed border-neutral-200 bg-neutral-50 p-6 text-sm text-neutral-500">
          Ничего не найдено.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-sm border border-neutral-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-50 text-left text-neutral-700">
              <tr>
                <th className="px-3 py-2">Компания</th>
                <th className="px-3 py-2">Тип</th>
                <th className="px-3 py-2">Регион / Город</th>
                <th className="px-3 py-2">Объявлений (запчасти)</th>
                <th className="px-3 py-2">Создан</th>
                <th className="px-3 py-2">Профиль</th>
              </tr>
            </thead>
            <tbody>
              {dealers.items.map((d) => (
                <tr key={d.userId} className="border-t border-neutral-100">
                  <td className="px-3 py-2">
                    <div className="font-medium text-neutral-900">{d.companyName}</div>
                    <div className="text-xs text-neutral-500">{d.name}</div>
                  </td>
                  <td className="px-3 py-2">{TYPE_LABELS[d.type]}</td>
                  <td className="px-3 py-2 text-neutral-700">
                    {[d.city, d.region].filter(Boolean).join(', ') || '—'}
                  </td>
                  <td className="px-3 py-2">{d.listingsCount}</td>
                  <td className="px-3 py-2 text-neutral-500">
                    {new Date(d.createdAt).toLocaleDateString('ru-RU')}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/users/${encodeURIComponent(d.userId)}`}
                      className="text-brand-red-600 hover:underline"
                    >
                      Открыть
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
