// Все объявления в админке: любой статус, поиск, счётчики по статусам.
// Данные — GET /admin/listings (см. apps/api/src/modules/admin/listings).
import Link from 'next/link';

import { apiFetch } from '@/lib/api-client';
import { publicEnv } from '@/lib/env';
import { requireSession } from '@/lib/session';

interface ListingItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  status: string;
  kind: string;
  year: number | null;
  mileage: number | null;
  cityName: string;
  regionName: string;
  createdAt: string;
  publishedAt: string | null;
  moderatedAt: string | null;
  rejectReason: string | null;
  fraudScore: number | null;
  cover: { url: string } | null;
  author: { email: string; role: string };
  moderatedByEmail: string | null;
}

interface ListingsResponse {
  items: ListingItem[];
  total: number;
  limit: number;
  offset: number;
  counts?: Record<string, number>;
}

type StatusTab = 'ALL' | 'PUBLISHED' | 'SUBMITTED' | 'NEEDS_HUMAN' | 'REJECTED' | 'DRAFT';

const PAGE_SIZE = 25;

const TABS: ReadonlyArray<{ key: StatusTab; label: string }> = [
  { key: 'ALL', label: 'Все' },
  { key: 'PUBLISHED', label: 'Опубликованы' },
  { key: 'SUBMITTED', label: 'На проверке' },
  { key: 'NEEDS_HUMAN', label: 'Антифрод' },
  { key: 'REJECTED', label: 'Отклонены' },
  { key: 'DRAFT', label: 'Черновики' },
];

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Черновик',
  SUBMITTED: 'На проверке',
  AUTO_APPROVED: 'Автоодобрено',
  NEEDS_HUMAN: 'Антифрод',
  PUBLISHED: 'Опубликовано',
  REJECTED: 'Отклонено',
  NEEDS_EDIT: 'Нужны правки',
  EXPIRED: 'Истекло',
  SOLD: 'Продано',
  ARCHIVED: 'В архиве',
  REPORTED: 'Жалоба',
};

const STATUS_CLASS: Record<string, string> = {
  PUBLISHED: 'bg-success-100 text-success-800',
  SUBMITTED: 'bg-info-100 text-info-800',
  NEEDS_HUMAN: 'bg-warning-100 text-warning-800',
  REJECTED: 'bg-danger-100 text-danger-800',
  DRAFT: 'bg-neutral-100 text-neutral-600',
};

const SITE_URL = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');

function siteUrl(path: string): string {
  return path.startsWith('http') ? path : `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

function listingsHref(tab: StatusTab, q: string, offset: number): string {
  const params = new URLSearchParams();
  if (tab !== 'ALL') params.set('status', tab);
  if (q) params.set('q', q);
  if (offset > 0) params.set('offset', String(offset));
  const qs = params.toString();
  return qs ? `/listings?${qs}` : '/listings';
}

export default async function ListingsAdminPage(props: {
  searchParams: Promise<{ status?: string; q?: string; offset?: string }>;
}) {
  await requireSession();
  const sp = await props.searchParams;
  const activeTab: StatusTab = TABS.find((tab) => tab.key === sp.status)?.key ?? 'ALL';
  const q = (sp.q ?? '').trim();
  const offset = Math.max(0, Number.parseInt(sp.offset ?? '0', 10) || 0);

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (activeTab !== 'ALL') params.set('status', activeTab);
  if (q) params.set('q', q);

  const res = await apiFetch(`/admin/listings?${params.toString()}`);
  const data: ListingsResponse = res.ok
    ? ((await res.json()) as ListingsResponse)
    : { items: [], total: 0, limit: PAGE_SIZE, offset };

  const totalAll = Object.values(data.counts ?? {}).reduce((sum, value) => sum + value, 0);
  const hasPrev = offset > 0;
  const hasNext = offset + data.items.length < data.total;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Объявления</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Все статусы, поиск по заголовку, номеру и email автора. На проверку — раздел{' '}
            <Link href="/moderation" className="font-medium text-brand-red-600 hover:underline">
              «Проверка объявлений»
            </Link>
            .
          </p>
        </div>
        <form method="get" className="flex items-center gap-2">
          {activeTab !== 'ALL' ? <input type="hidden" name="status" value={activeTab} /> : null}
          <label htmlFor="listing-search" className="sr-only">
            Поиск по объявлениям
          </label>
          <input
            id="listing-search"
            name="q"
            defaultValue={q}
            placeholder="Заголовок, номер или email"
            className="h-9 rounded-sm border border-neutral-200 px-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-sm bg-brand-red-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-red-600"
          >
            Найти
          </button>
        </form>
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Фильтр по статусу">
        {TABS.map((tab) => {
          const count =
            tab.key === 'ALL' ? totalAll : (data.counts?.[tab.key] ?? 0);
          const active = tab.key === activeTab;
          return (
            <Link
              key={tab.key}
              href={listingsHref(tab.key, q, 0)}
              className={
                active
                  ? 'rounded-sm bg-brand-red-500 px-3 py-1.5 text-sm text-white'
                  : 'rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100'
              }
            >
              {tab.label} <span className="tabular-nums opacity-70">{count}</span>
            </Link>
          );
        })}
      </nav>

      <div className="overflow-x-auto rounded-sm border border-neutral-200 bg-white">
        {data.items.length === 0 ? (
          <div className="p-6 text-sm text-neutral-500">
            {q ? `По запросу «${q}» ничего не найдено.` : 'Объявлений с таким статусом нет.'}
          </div>
        ) : (
          <table className="w-full min-w-[880px] text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-3 py-2">Фото</th>
                <th className="px-3 py-2">Объявление</th>
                <th className="px-3 py-2">Цена</th>
                <th className="px-3 py-2">Автор</th>
                <th className="px-3 py-2">Статус</th>
                <th className="px-3 py-2">Риск</th>
                <th className="px-3 py-2">Создано</th>
                <th className="px-3 py-2">На сайте</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id} className="border-t border-neutral-100 align-top">
                  <td className="px-3 py-2">
                    {item.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={siteUrl(item.cover.url)}
                        alt=""
                        width={64}
                        height={48}
                        loading="lazy"
                        className="rounded-sm border border-neutral-100 object-cover"
                      />
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-neutral-900">{item.title}</div>
                    <div className="text-xs text-neutral-500">
                      {item.shortId} · {item.year ?? '—'} ·{' '}
                      {item.mileage ? `${item.mileage.toLocaleString('ru-RU')} км` : '—'}
                    </div>
                    <div className="text-xs text-neutral-500">{item.cityName}</div>
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {Number(item.price).toLocaleString('ru-RU')} ₽
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-600">{item.author.email}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-sm px-2 py-0.5 text-xs ${STATUS_CLASS[item.status] ?? 'bg-neutral-100 text-neutral-600'}`}
                    >
                      {STATUS_LABEL[item.status] ?? item.status}
                    </span>
                    {item.rejectReason ? (
                      <div className="mt-1 max-w-[220px] text-xs text-neutral-500">
                        {item.rejectReason}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    {item.fraudScore === null ? (
                      <span className="text-xs text-neutral-400">—</span>
                    ) : (
                      <span
                        className={`rounded-sm px-2 py-0.5 text-xs font-medium ${
                          item.fraudScore >= 70
                            ? 'bg-danger-100 text-danger-800'
                            : item.fraudScore >= 40
                              ? 'bg-warning-100 text-warning-800'
                              : 'bg-success-100 text-success-800'
                        }`}
                      >
                        {item.fraudScore}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-500">
                    {new Date(item.createdAt).toLocaleDateString('ru-RU')}
                  </td>
                  <td className="px-3 py-2">
                    {item.status === 'PUBLISHED' ? (
                      <a
                        href={`${SITE_URL}/listing/${item.shortId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-brand-red-600 hover:underline"
                      >
                        открыть ↗
                      </a>
                    ) : (
                      <Link
                        href="/moderation"
                        className="text-xs font-medium text-neutral-500 hover:underline"
                      >
                        в очередь
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data.total > PAGE_SIZE ? (
        <nav className="flex items-center justify-between text-sm" aria-label="Страницы списка">
          <span className="text-neutral-500">
            Показано {offset + 1}–{offset + data.items.length} из {data.total}
          </span>
          <div className="flex gap-2">
            {hasPrev ? (
              <Link
                href={listingsHref(activeTab, q, Math.max(0, offset - PAGE_SIZE))}
                className="rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 hover:bg-neutral-100"
              >
                ← Назад
              </Link>
            ) : null}
            {hasNext ? (
              <Link
                href={listingsHref(activeTab, q, offset + PAGE_SIZE)}
                className="rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 hover:bg-neutral-100"
              >
                Вперёд →
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
