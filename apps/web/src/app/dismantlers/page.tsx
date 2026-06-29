import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { DealerTypeBadge } from '@/components/dealer/DealerTypeBadge';
import { publicEnv } from '@/lib/env';

interface RegionDto {
  id: string;
  iso: string;
  name: string;
}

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

interface RegionsResponse {
  items: RegionDto[];
}

// На Windows Node 18+ fetch резолвит "localhost" в ::1 → ECONNREFUSED.
function getServerApiBase(): string {
  const raw = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return raw.replace(/^(https?:\/\/)localhost(?=[:/])/i, '$1127.0.0.1');
}

async function fetchDealers(regionId?: string): Promise<DealersResponse> {
  const apiBase = getServerApiBase();
  const params = new URLSearchParams({ type: 'DISMANTLING', limit: '50' });
  if (regionId) params.set('regionId', regionId);
  try {
    const res = await fetch(`${apiBase}/dealers?${params.toString()}`, {
      next: { revalidate: 120 },
      headers: { 'x-client': 'web-ssr' },
    });
    if (!res.ok) return { items: [], page: { nextCursor: null, limit: 50 } };
    return (await res.json()) as DealersResponse;
  } catch {
    return { items: [], page: { nextCursor: null, limit: 50 } };
  }
}

async function fetchRegions(): Promise<RegionDto[]> {
  const apiBase = getServerApiBase();
  try {
    const res = await fetch(`${apiBase}/catalog/regions`, {
      next: { revalidate: 3600 },
      headers: { 'x-client': 'web-ssr' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as RegionsResponse;
    return data.items;
  } catch {
    return [];
  }
}

export const metadata: Metadata = {
  title: 'Авторазборки — Avto05.ru',
  description:
    'Каталог авторазборок Дагестана и Северного Кавказа. Запчасти, узлы и кузовные элементы от проверенных продавцов.',
  alternates: { canonical: '/dismantlers' },
};

export default async function DismantlersPage(props: {
  searchParams: Promise<{ regionId?: string }>;
}) {
  const { regionId } = await props.searchParams;
  const [dealers, regions, t] = await Promise.all([
    fetchDealers(regionId),
    fetchRegions(),
    getTranslations('dealer.dismantlers'),
  ]);

  const items = dealers.items;
  const isFiltered = !!regionId;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold text-neutral-900">{t('title')}</h1>
        <p className="text-neutral-600">{t('subtitle')}</p>
      </header>

      <RegionChips regions={regions} activeId={regionId ?? null} allLabel={t('regionAll')} />

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 p-10 text-center text-neutral-500">
          {isFiltered ? t('empty') : t('emptyAll')}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((d) => (
            <DismantlerCard key={d.userId} dealer={d} />
          ))}
        </ul>
      )}
    </main>
  );
}

function RegionChips({
  regions,
  activeId,
  allLabel,
}: {
  regions: RegionDto[];
  activeId: string | null;
  allLabel: string;
}) {
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Фильтр по региону">
      <Link
        href="/dismantlers"
        className={chipClass(activeId === null)}
        prefetch={false}
        data-active={activeId === null}
      >
        {allLabel}
      </Link>
      {regions.map((r) => (
        <Link
          key={r.id}
          href={`/dismantlers?regionId=${encodeURIComponent(r.id)}`}
          className={chipClass(activeId === r.id)}
          prefetch={false}
          data-active={activeId === r.id}
        >
          {r.name}
        </Link>
      ))}
    </nav>
  );
}

function chipClass(active: boolean): string {
  return [
    'inline-flex items-center rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
    active
      ? 'bg-brand-red-600 text-white'
      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200',
  ].join(' ');
}

function DismantlerCard({ dealer }: { dealer: DealerListItem }) {
  const initial = dealer.name.charAt(0).toUpperCase();
  const location = [dealer.city, dealer.region].filter(Boolean).join(', ');
  const countLabel = formatListings(dealer.listingsCount);
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
      <header className="flex items-center gap-3">
        {dealer.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dealer.avatarUrl}
            alt={dealer.name}
            width={48}
            height={48}
            className="h-12 w-12 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-lg text-neutral-500">
            {initial}
          </div>
        )}
        <div className="flex flex-1 flex-col gap-1">
          <span className="line-clamp-1 text-base font-semibold text-neutral-900">
            {dealer.companyName || dealer.name}
          </span>
          <DealerTypeBadge type={dealer.type} />
        </div>
      </header>
      {location ? <p className="text-sm text-neutral-600">{location}</p> : null}
      <p className="text-sm text-neutral-500">{countLabel}</p>
      <Link
        href={`/users/${encodeURIComponent(dealer.userId)}`}
        className="mt-auto inline-flex items-center justify-center rounded-md border border-neutral-200 px-3 py-2 text-sm font-medium text-neutral-800 hover:border-brand-red-300 hover:text-brand-red-700"
      >
        Открыть профиль →
      </Link>
    </li>
  );
}

function formatListings(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (n === 0) return 'Нет объявлений';
  if (m10 === 1 && m100 !== 11) return `${n} объявление`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} объявления`;
  return `${n} объявлений`;
}
