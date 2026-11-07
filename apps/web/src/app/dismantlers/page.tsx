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

const DEALERS_REVALIDATE_SECONDS = process.env.NODE_ENV === 'production' ? 120 : 0;

// Северный Кавказ — основные регионы, остальные доступны в селекте.
const POPULAR_REGION_ISO = new Set(['RU-DA', 'RU-CE', 'RU-IN', 'RU-KB', 'RU-KC', 'RU-SE', 'RU-STA']);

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
      next: { revalidate: DEALERS_REVALIDATE_SECONDS },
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
  title: 'Авторазборки',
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
  const isFiltered = Boolean(regionId);
  const popularRegions = regions.filter((r) => POPULAR_REGION_ISO.has(r.iso));
  const activeRegion = regions.find((r) => r.id === regionId);

  return (
    <div className="container-content py-6 sm:py-8">
      <nav aria-label="breadcrumb" className="mb-4 text-sm text-neutral-500">
        <Link href="/" className="hover:text-neutral-900">
          Главная
        </Link>
        <span className="mx-1.5 text-neutral-300">›</span>
        <span className="text-neutral-900">Авторазборки</span>
      </nav>

      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl">
            {t('title')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-500 sm:text-base">
            {t('subtitle')}
          </p>
        </div>
        <span className="inline-flex items-center rounded-full bg-theme-blue-50 px-3 py-1.5 text-sm font-medium text-theme-blue-800">
          {items.length} {plural(items.length, 'разборка', 'разборки', 'разборок')}
        </span>
      </header>

      <section className="mb-5 rounded-xl border border-neutral-200 bg-white p-3 shadow-sm sm:p-4">
        <form
          method="get"
          action="/dismantlers"
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Регион
            <select
              name="regionId"
              defaultValue={regionId ?? ''}
              className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-regular normal-case tracking-normal text-neutral-900 outline-none focus:border-theme-blue-400 focus:ring-2 focus:ring-theme-blue-100"
            >
              <option value="">Все регионы</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-theme-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-theme-blue-800"
          >
            Показать
          </button>
          {isFiltered ? (
            <Link
              href="/dismantlers"
              prefetch={false}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-200 px-4 text-sm font-medium text-neutral-700 hover:border-theme-blue-300 hover:text-theme-blue-700"
            >
              Сбросить
            </Link>
          ) : null}
        </form>

        <div className="mt-3 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          <RegionChip href="/dismantlers" active={!isFiltered} label={t('regionAll')} />
          {popularRegions.map((region) => (
            <RegionChip
              key={region.id}
              href={`/dismantlers?regionId=${encodeURIComponent(region.id)}`}
              active={regionId === region.id}
              label={region.name}
            />
          ))}
        </div>
      </section>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 p-10 text-center">
          <p className="text-base font-medium text-neutral-700">
            {isFiltered ? t('empty') : t('emptyAll')}
          </p>
          {isFiltered && activeRegion ? (
            <Link
              href="/dismantlers"
              prefetch={false}
              className="mt-3 inline-flex text-sm font-medium text-theme-blue-700 hover:text-theme-blue-800"
            >
              Показать все регионы
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((dealer) => (
            <DismantlerCard key={dealer.userId} dealer={dealer} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RegionChip({
  href,
  active,
  label,
}: {
  href: string;
  active: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={
        active
          ? 'inline-flex shrink-0 items-center rounded-full bg-theme-blue-700 px-3 py-1.5 text-sm font-medium text-white'
          : 'inline-flex shrink-0 items-center rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:border-theme-blue-300 hover:text-theme-blue-700'
      }
    >
      {label}
    </Link>
  );
}

function DismantlerCard({ dealer }: { dealer: DealerListItem }) {
  const initial = dealer.name.charAt(0).toUpperCase();
  const countLabel = formatListings(dealer.listingsCount);

  return (
    <li className="flex flex-col rounded-xl border border-neutral-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start gap-3">
        {dealer.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dealer.avatarUrl}
            alt={dealer.name}
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-theme-blue-50 text-lg font-semibold text-theme-blue-700">
            {initial}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-neutral-900">
            {dealer.companyName || dealer.name}
          </h2>
          <div className="mt-1">
            <DealerTypeBadge type={dealer.type} />
          </div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-neutral-100 pt-3 text-xs">
        <div className="min-w-0">
          <dt className="text-neutral-400">Город</dt>
          <dd className="mt-0.5 truncate font-medium text-neutral-700">{dealer.city ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-neutral-400">Запчасти</dt>
          <dd className="mt-0.5 font-medium text-neutral-700">{countLabel}</dd>
        </div>
      </dl>

      <Link
        href={`/users/${encodeURIComponent(dealer.userId)}`}
        prefetch={false}
        className="mt-4 inline-flex h-9 items-center justify-center rounded-lg bg-theme-blue-50 px-3 text-sm font-semibold text-theme-blue-800 transition-colors hover:bg-theme-blue-100"
      >
        Профиль разборки →
      </Link>
    </li>
  );
}

function formatListings(n: number): string {
  if (n === 0) return 'Нет';
  return `${n} ${plural(n, 'объявление', 'объявления', 'объявлений')}`;
}

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
