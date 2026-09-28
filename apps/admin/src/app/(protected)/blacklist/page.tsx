// [track-K] Admin UI — Блэклист.
// [phase-2.5 #2] Через apiFetch.
import { revalidatePath } from 'next/cache';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface BlacklistItem {
  id: string;
  type: 'PHONE' | 'EMAIL' | 'IP';
  value: string;
  reason: string;
  addedById: string;
  createdAt: string;
  expiresAt: string | null;
}

interface ListResponse {
  items: BlacklistItem[];
  page: { nextCursor: string | null; limit: number };
}

async function loadList(type?: string): Promise<ListResponse> {
  const qs = new URLSearchParams({ limit: '100' });
  if (type) qs.set('type', type);
  const res = await apiFetch(`/admin/blacklist?${qs.toString()}`);
  if (!res.ok) return { items: [], page: { nextCursor: null, limit: 0 } };
  return (await res.json()) as ListResponse;
}

async function createEntry(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const type = String(formData.get('type') ?? '');
  const value = String(formData.get('value') ?? '').trim();
  const reason = String(formData.get('reason') ?? '').trim();
  const expiresAtRaw = String(formData.get('expiresAt') ?? '').trim();
  if (!type || !value || !reason) return;
  await apiFetch(`/admin/blacklist`, {
    method: 'POST',
    json: {
      type,
      value,
      reason,
      expiresAt: expiresAtRaw ? new Date(expiresAtRaw).toISOString() : undefined,
    },
  });
  revalidatePath('/blacklist');
}

async function removeEntry(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  await apiFetch(`/admin/blacklist/${encodeURIComponent(id)}`, { method: 'DELETE' });
  revalidatePath('/blacklist');
}

const TYPE_LABELS: Record<BlacklistItem['type'], string> = {
  PHONE: 'Телефон',
  EMAIL: 'Email',
  IP: 'IP-адрес',
};

export default async function BlacklistPage(props: { searchParams: Promise<{ type?: string }> }) {
  await requireSession();
  const sp = await props.searchParams;
  const type = sp.type && ['PHONE', 'EMAIL', 'IP'].includes(sp.type) ? sp.type : undefined;
  const list = await loadList(type);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-baseline justify-between">
        <h2 className="text-2xl font-bold text-neutral-900">Блэклист</h2>
        <nav className="flex gap-2 text-sm">
          <a
            href="?"
            className={
              !type
                ? 'rounded-sm bg-brand-red-500 px-3 py-1 text-white'
                : 'rounded-sm border border-neutral-200 px-3 py-1 text-neutral-700'
            }
          >
            Все
          </a>
          {(['PHONE', 'EMAIL', 'IP'] as const).map((t) => (
            <a
              key={t}
              href={`?type=${t}`}
              className={
                t === type
                  ? 'rounded-sm bg-brand-red-500 px-3 py-1 text-white'
                  : 'rounded-sm border border-neutral-200 px-3 py-1 text-neutral-700'
              }
            >
              {TYPE_LABELS[t]}
            </a>
          ))}
        </nav>
      </header>

      <form
        action={createEntry}
        className="grid grid-cols-1 gap-3 rounded-sm border border-neutral-200 bg-white p-4 md:grid-cols-5"
      >
        <select
          name="type"
          required
          className="h-10 rounded-sm border border-neutral-200 px-3 text-sm"
          defaultValue="PHONE"
        >
          <option value="PHONE">Телефон</option>
          <option value="EMAIL">Email</option>
          <option value="IP">IP</option>
        </select>
        <input
          name="value"
          required
          placeholder="Значение"
          className="h-10 rounded-sm border border-neutral-200 px-3 text-sm"
        />
        <input
          name="reason"
          required
          placeholder="Причина"
          className="h-10 rounded-sm border border-neutral-200 px-3 text-sm md:col-span-2"
        />
        <input
          name="expiresAt"
          type="datetime-local"
          className="h-10 rounded-sm border border-neutral-200 px-3 text-sm"
        />
        <button
          type="submit"
          className="col-span-1 h-10 rounded-sm bg-brand-red-500 px-4 text-sm font-medium text-white md:col-span-5"
        >
          Добавить в блэклист
        </button>
      </form>

      <div className="overflow-hidden rounded-sm border border-neutral-200 bg-white">
        {list.items.length === 0 ? (
          <div className="p-6 text-sm text-neutral-500">
            Пусто. Если ожидали записи — проверьте JWT-мост admin↔API (известный блокер, см.
            HANDOVER-track-K.md).
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-3 py-2">Тип</th>
                <th className="px-3 py-2">Значение</th>
                <th className="px-3 py-2">Причина</th>
                <th className="px-3 py-2">Создано</th>
                <th className="px-3 py-2">Истекает</th>
                <th className="px-3 py-2">Действия</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((item) => (
                <tr key={item.id} className="border-t border-neutral-100">
                  <td className="px-3 py-2 font-medium">{TYPE_LABELS[item.type]}</td>
                  <td className="px-3 py-2 font-mono text-xs">{item.value}</td>
                  <td className="px-3 py-2 text-neutral-700">{item.reason}</td>
                  <td className="px-3 py-2 text-xs text-neutral-500">
                    {new Date(item.createdAt).toLocaleString('ru-RU')}
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-500">
                    {item.expiresAt
                      ? new Date(item.expiresAt).toLocaleString('ru-RU')
                      : 'бессрочно'}
                  </td>
                  <td className="px-3 py-2">
                    <form action={removeEntry}>
                      <input type="hidden" name="id" value={item.id} />
                      <button
                        type="submit"
                        className="rounded-sm border border-neutral-200 px-3 py-1 text-xs text-neutral-700 hover:bg-neutral-50"
                      >
                        Удалить
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
