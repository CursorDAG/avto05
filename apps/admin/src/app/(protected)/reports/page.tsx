// Жалобы пользователей: объявления, пользователи, отзывы.
// Решение может применить действие: скрыть объявление или забанить автора.
import { revalidatePath } from 'next/cache';
import Link from 'next/link';

import { apiFetch } from '@/lib/api-client';
import { publicEnv } from '@/lib/env';
import { requireSession } from '@/lib/session';

interface ReportItem {
  id: string;
  targetType: 'LISTING' | 'USER' | 'REVIEW' | 'MESSAGE';
  reason: string;
  comment: string | null;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  resolution: string | null;
  reporter: { email: string; name: string };
  listing: { id: string; shortId: string; title: string; status: string } | null;
  targetUser: { id: string; email: string; name: string; status: string } | null;
  review: { id: string; rating: number; text: string; status: string } | null;
}

interface ListResponse {
  items: ReportItem[];
  total: number;
  counts?: Record<string, number>;
}

type StatusTab = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';

const TABS: ReadonlyArray<{ key: StatusTab; label: string }> = [
  { key: 'OPEN', label: 'Открытые' },
  { key: 'IN_REVIEW', label: 'В работе' },
  { key: 'RESOLVED', label: 'Решены' },
  { key: 'REJECTED', label: 'Отклонены' },
];

const REASON_LABEL: Record<string, string> = {
  SPAM: 'Спам',
  FRAUD: 'Мошенничество',
  WRONG_CATEGORY: 'Неверная категория',
  PROHIBITED: 'Запрещённый товар',
  DUPLICATE: 'Дубликат',
  INSULT: 'Оскорбления',
  FAKE: 'Фейковый отзыв',
  OTHER: 'Другое',
};

const TARGET_LABEL: Record<ReportItem['targetType'], string> = {
  LISTING: 'Объявление',
  USER: 'Пользователь',
  REVIEW: 'Отзыв',
  MESSAGE: 'Сообщение',
};

const SITE_URL = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');

function reportsHref(tab: StatusTab): string {
  return `/reports?status=${tab}`;
}

// Две отдельные server-action вместо одного обработчика с submitter-кнопкой:
// React не гарантирует передачу name/value кликнутой кнопки в FormData.
async function confirmReport(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const action = String(formData.get('action') ?? 'NONE');
  const resolution = String(formData.get('resolution') ?? '').trim() || 'Нарушение подтверждено';
  if (!id) return;

  await apiFetch(`/admin/reports/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
    json: { resolution, action },
  });
  revalidatePath('/reports');
}

async function rejectReport(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const resolution = String(formData.get('resolution') ?? '').trim() || 'Жалоба не подтвердилась';
  if (!id) return;

  await apiFetch(`/admin/reports/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
    json: { resolution, action: 'NONE' },
  });
  revalidatePath('/reports');
}

export default async function ReportsAdminPage(props: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const sp = await props.searchParams;
  const activeTab: StatusTab = TABS.find((tab) => tab.key === sp.status)?.key ?? 'OPEN';

  const params = new URLSearchParams({ status: activeTab, limit: '50' });
  const res = await apiFetch(`/admin/reports?${params.toString()}`);
  const data: ListResponse = res.ok
    ? ((await res.json()) as ListResponse)
    : { items: [], total: 0 };

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Жалобы пользователей</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Массовые жалобы скрывают объявление автоматически (порог — в /config).
            Если жалобы отклонены и других открытых нет, объявление вернётся в публикацию.
          </p>
        </div>
        <Link
          href={reportsHref(activeTab)}
          className="rounded-sm border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
        >
          Обновить
        </Link>
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Статус жалоб">
        {TABS.map((tab) => {
          const count = data.counts?.[tab.key] ?? 0;
          const active = tab.key === activeTab;
          return (
            <Link
              key={tab.key}
              href={reportsHref(tab.key)}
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

      {data.items.length === 0 ? (
        <div className="rounded-sm border border-neutral-200 bg-white p-6 text-sm text-neutral-500">
          Жалоб с таким статусом нет.
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.items.map((item) => {
            const isOpen = item.status === 'OPEN' || item.status === 'IN_REVIEW';
            return (
              <li key={item.id} className="rounded-sm border border-neutral-200 bg-white p-4">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="rounded-sm bg-brand-red-50 px-2 py-0.5 text-xs font-medium text-brand-red-700">
                    {REASON_LABEL[item.reason] ?? item.reason}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {TARGET_LABEL[item.targetType]}
                  </span>
                  <span className="text-xs text-neutral-500">
                    от {item.reporter.email}
                  </span>
                  <span className="ml-auto text-xs text-neutral-400">
                    {new Date(item.createdAt).toLocaleString('ru-RU')}
                  </span>
                </div>

                <div className="mt-2 text-sm text-neutral-900">
                  {item.listing ? (
                    <>
                      <span className="font-medium">{item.listing.title}</span>{' '}
                      <span className="text-xs text-neutral-500">
                        {item.listing.shortId} · {item.listing.status}
                      </span>{' '}
                      {item.listing.status === 'PUBLISHED' ? (
                        <a
                          href={`${SITE_URL}/listing/${item.listing.shortId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-brand-red-600 hover:underline"
                        >
                          открыть ↗
                        </a>
                      ) : null}
                    </>
                  ) : null}
                  {item.targetUser ? (
                    <span className="font-medium">
                      {item.targetUser.name} · {item.targetUser.email} · {item.targetUser.status}
                    </span>
                  ) : null}
                  {item.review ? (
                    <span>
                      Отзыв {item.review.rating}★: {item.review.text.slice(0, 160)}
                    </span>
                  ) : null}
                </div>

                {item.comment ? (
                  <p className="mt-2 rounded-sm bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
                    {item.comment}
                  </p>
                ) : null}

                {item.resolution ? (
                  <p className="mt-2 text-xs text-neutral-500">
                    Решение: {item.resolution}
                    {item.resolvedAt
                      ? ` · ${new Date(item.resolvedAt).toLocaleString('ru-RU')}`
                      : ''}
                  </p>
                ) : null}

                {isOpen ? (
                  <form action={confirmReport} className="mt-3 flex flex-wrap items-start gap-2">
                    <input type="hidden" name="id" value={item.id} />
                    <input
                      name="resolution"
                      placeholder="Резолюция (видна в audit-логе)"
                      className="h-9 min-w-0 flex-1 rounded-sm border border-neutral-200 px-2 text-sm"
                    />
                    {item.targetType === 'LISTING' ? (
                      <select
                        name="action"
                        defaultValue="HIDE_LISTING"
                        className="h-9 rounded-sm border border-neutral-200 px-2 text-sm"
                        aria-label="Действие"
                      >
                        <option value="HIDE_LISTING">Скрыть объявление</option>
                        <option value="BAN_USER">Забанить автора</option>
                        <option value="WARN">Предупреждение</option>
                      </select>
                    ) : (
                      <select
                        name="action"
                        defaultValue="BAN_USER"
                        className="h-9 rounded-sm border border-neutral-200 px-2 text-sm"
                        aria-label="Действие"
                      >
                        <option value="BAN_USER">Забанить</option>
                        <option value="WARN">Предупреждение</option>
                      </select>
                    )}
                    <button
                      type="submit"
                      className="rounded-sm bg-brand-red-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-red-600"
                    >
                      Подтвердить
                    </button>
                    <button
                      type="submit"
                      formAction={rejectReport}
                      className="rounded-sm border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
                    >
                      Отклонить жалобу
                    </button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
