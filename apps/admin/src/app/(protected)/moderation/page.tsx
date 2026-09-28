// Очередь модерации: SUBMITTED (премодерация включена) + NEEDS_HUMAN (антифрод).
// Данные и решения — через API /admin/moderation/*, авторизация через apiFetch.
import { revalidatePath } from 'next/cache';
import Image from 'next/image';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface QueueItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  status: string;
  fraudScore: number | null;
  createdAt: string;
  author: { email: string; verifiedPhones: Array<{ phone: string }> };
  thumbnail: string | null;
}

interface QueueResponse {
  items: QueueItem[];
  total: number;
}

interface StatsResponse {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
}

const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: 'Новое',
  NEEDS_HUMAN: 'Антифрод',
};

async function loadQueue(): Promise<QueueResponse> {
  const res = await apiFetch('/admin/moderation/queue');
  if (!res.ok) return { items: [], total: 0 };
  return (await res.json()) as QueueResponse;
}

async function loadStats(): Promise<StatsResponse | null> {
  const res = await apiFetch('/admin/moderation/stats');
  if (!res.ok) return null;
  return (await res.json()) as StatsResponse;
}

async function approve(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  await apiFetch(`/admin/moderation/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    json: {},
  });
  revalidatePath('/moderation');
}

async function reject(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const reason = String(formData.get('reason') ?? '').trim();
  if (!id || !reason) return;
  await apiFetch(`/admin/moderation/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    json: { reason },
  });
  revalidatePath('/moderation');
}

export default async function ModerationPage() {
  await requireSession();
  const [queue, stats] = await Promise.all([loadQueue(), loadStats()]);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl font-bold text-neutral-900">Модерация</h2>
        {stats ? (
          <p className="text-sm text-neutral-500">
            В очереди: {stats.pending} · одобрено сегодня: {stats.approvedToday} · отклонено
            сегодня: {stats.rejectedToday}
          </p>
        ) : null}
      </header>

      {queue.items.length === 0 ? (
        <div className="rounded-sm border border-neutral-200 bg-white p-6 text-sm text-neutral-500">
          Очередь пуста. Премодерация включается ключом moderation.listingsRequireApproval в разделе
          «Конфигурация».
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-4 rounded-sm border border-neutral-200 bg-white p-4 sm:flex-row"
            >
              {item.thumbnail ? (
                <Image
                  src={item.thumbnail}
                  alt={item.title}
                  width={192}
                  height={144}
                  unoptimized
                  className="shrink-0 self-start rounded-sm object-cover"
                />
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-base font-semibold text-neutral-900">{item.title}</h3>
                  <span className="rounded-sm bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                    {STATUS_LABEL[item.status] ?? item.status}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {item.shortId} · риск {item.fraudScore ?? 0}
                  </span>
                </div>
                <p className="text-sm text-neutral-700">
                  {Number(item.price).toLocaleString('ru-RU')} ₽ · {item.author.email}
                  {item.author.verifiedPhones[0] ? ` · ${item.author.verifiedPhones[0].phone}` : ''}
                </p>
                <p className="text-xs text-neutral-500">
                  Создано {new Date(item.createdAt).toLocaleString('ru-RU')}
                </p>
                <div className="flex flex-wrap items-start gap-3">
                  <form action={approve}>
                    <input type="hidden" name="id" value={item.id} />
                    <button
                      type="submit"
                      className="rounded-sm bg-brand-red-500 px-3 py-2 text-sm font-medium text-white"
                    >
                      Одобрить
                    </button>
                  </form>
                  <form action={reject} className="flex flex-1 flex-wrap items-start gap-2">
                    <input type="hidden" name="id" value={item.id} />
                    <label className="sr-only" htmlFor={`reason-${item.id}`}>
                      Причина отклонения
                    </label>
                    <input
                      id={`reason-${item.id}`}
                      name="reason"
                      required
                      maxLength={1000}
                      placeholder="Причина отклонения"
                      className="h-9 min-w-0 flex-1 rounded-sm border border-neutral-200 px-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-sm border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-800"
                    >
                      Отклонить
                    </button>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {queue.total > queue.items.length ? (
        <p className="text-xs text-neutral-500">
          Показано {queue.items.length} из {queue.total}.
        </p>
      ) : null}
    </div>
  );
}
