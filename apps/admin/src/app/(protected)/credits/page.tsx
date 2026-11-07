import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
}

interface CreditItem {
  id: string;
  type: 'TOP' | 'URGENT' | string;
  quantity: number;
  source: string;
  note: string | null;
  expiresAt: string | null;
  createdAt: string;
}

interface CreditsResponse {
  userId: string;
  balances: Record<'TOP' | 'URGENT', number>;
  items: CreditItem[];
}

const TYPE_LABEL: Record<string, string> = { TOP: 'ТОП', URGENT: 'Срочно' };

function creditsHref(userId: string, q: string, extra?: Record<string, string>): string {
  const params = new URLSearchParams({ userId });
  if (q) params.set('q', q);
  for (const [key, value] of Object.entries(extra ?? {})) params.set(key, value);
  return `/credits?${params.toString()}`;
}

async function grantCredits(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const userId = String(formData.get('userId') ?? '');
  const type = String(formData.get('type') ?? '');
  const quantity = Number(formData.get('quantity') ?? 1);
  const note = String(formData.get('note') ?? '').trim();
  const q = String(formData.get('q') ?? '');
  if (!userId) return;
  const res = await apiFetch('/admin/promotion-credits/grant', {
    method: 'POST',
    json: { userId, type, quantity, note: note || undefined },
  });
  revalidatePath('/credits');
  redirect(creditsHref(userId, q, res.ok ? { ok: 'grant' } : { error: 'grant' }));
}

async function revokeCredits(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const userId = String(formData.get('userId') ?? '');
  const type = String(formData.get('type') ?? '');
  const quantity = Number(formData.get('quantity') ?? 1);
  const q = String(formData.get('q') ?? '');
  if (!userId) return;
  const res = await apiFetch('/admin/promotion-credits/revoke', {
    method: 'POST',
    json: { userId, type, quantity },
  });
  revalidatePath('/credits');
  redirect(creditsHref(userId, q, res.ok ? { ok: 'revoke' } : { error: 'revoke' }));
}

async function revokeAll(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const type = String(formData.get('type') ?? '');
  const res = await apiFetch('/admin/promotion-credits/revoke-all', {
    method: 'POST',
    json: { type },
  });
  revalidatePath('/credits');
  redirect(`/credits?${res.ok ? 'ok=revokeAll' : 'error=revokeAll'}`);
}

async function grantAll(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const type = String(formData.get('type') ?? '');
  const quantity = Number(formData.get('quantity') ?? 1);
  const note = String(formData.get('note') ?? '').trim();
  const res = await apiFetch('/admin/promotion-credits/grant-all', {
    method: 'POST',
    json: { type, quantity, note: note || undefined },
  });
  revalidatePath('/credits');
  redirect(`/credits?${res.ok ? 'ok=all' : 'error=all'}`);
}

export default async function CreditsAdminPage(props: {
  searchParams: Promise<{ q?: string; userId?: string; ok?: string; error?: string }>;
}) {
  await requireSession();
  const { q = '', userId = '', ok, error } = await props.searchParams;

  let users: AdminUser[] = [];
  if (q.trim().length > 1) {
    const res = await apiFetch(`/admin/users?q=${encodeURIComponent(q.trim())}&limit=20`);
    if (res.ok) {
      const body = (await res.json()) as { items: AdminUser[] };
      users = body.items ?? [];
    }
  }

  let selected: CreditsResponse | null = null;
  if (userId) {
    const res = await apiFetch(`/admin/promotion-credits?userId=${encodeURIComponent(userId)}`);
    if (res.ok) selected = (await res.json()) as CreditsResponse;
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold text-neutral-900">Бонусы продвижения</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Начисляйте и списывайте ТОП/Срочно вручную, выдавайте всем пользователям. Новые аккаунты
          получают 2 «Срочно» и 1 «ТОП» автоматически.
        </p>
      </header>

      {ok || error ? (
        <div
          className={
            ok
              ? 'rounded-sm border border-success-200 bg-success-50 px-3 py-2 text-sm text-success-800'
              : 'rounded-sm border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-800'
          }
        >
          {ok === 'grant' && 'Бонусы начислены.'}
          {ok === 'revoke' && 'Бонусы списаны.'}
          {ok === 'all' && 'Бонусы начислены всем пользователям.'}
          {ok === 'revokeAll' && 'Бонусы выбранного типа списаны у всех.'}
          {error && 'Операция не удалась: проверьте количество и баланс.'}
        </div>
      ) : null}

      <section className="rounded-sm border border-neutral-200 bg-white p-4">
        <form method="get" action="/credits" className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-neutral-500">
            Поиск пользователя
            <input
              name="q"
              defaultValue={q}
              placeholder="Email или имя"
              className="h-10 rounded-sm border border-neutral-200 px-3 text-sm text-neutral-900"
            />
          </label>
          <button
            type="submit"
            className="h-10 rounded-sm bg-brand-red-500 px-4 text-sm font-semibold text-white hover:bg-brand-red-600"
          >
            Найти
          </button>
        </form>
        {q.trim().length > 1 ? (
          users.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-500">Никого не нашли.</p>
          ) : (
            <ul className="mt-3 divide-y divide-neutral-100">
              {users.map((user) => (
                <li key={user.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-neutral-900">{user.name}</p>
                    <p className="truncate text-xs text-neutral-500">
                      {user.email} · {user.role} · {user.status}
                    </p>
                  </div>
                  <Link
                    href={creditsHref(user.id, q)}
                    className="shrink-0 rounded-sm border border-neutral-200 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50"
                  >
                    Бонусы
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </section>

      {selected ? (
        <section className="rounded-sm border border-neutral-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-neutral-900">
              Пользователь {selected.userId.slice(0, 10)}…
            </h2>
            <div className="flex gap-2 text-sm">
              <span className="rounded-sm bg-warning-100 px-2 py-1 text-warning-900">
                ТОП: {selected.balances.TOP}
              </span>
              <span className="rounded-sm bg-danger-100 px-2 py-1 text-danger-900">
                Срочно: {selected.balances.URGENT}
              </span>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <form action={grantCredits} className="flex flex-col gap-2 rounded-sm border border-neutral-200 p-3">
              <input type="hidden" name="userId" value={selected.userId} />
              <input type="hidden" name="q" value={q} />
              <p className="text-sm font-semibold text-neutral-900">Начислить</p>
              <div className="flex gap-2">
                <select name="type" className="h-9 flex-1 rounded-sm border border-neutral-200 px-2 text-sm">
                  <option value="TOP">ТОП</option>
                  <option value="URGENT">Срочно</option>
                </select>
                <input
                  name="quantity"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={1}
                  className="h-9 w-20 rounded-sm border border-neutral-200 px-2 text-sm"
                />
              </div>
              <input
                name="note"
                placeholder="Комментарий (необязательно)"
                className="h-9 rounded-sm border border-neutral-200 px-2 text-sm"
              />
              <button type="submit" className="h-9 rounded-sm bg-success-600 text-sm font-semibold text-white">
                Начислить
              </button>
            </form>

            <form action={revokeCredits} className="flex flex-col gap-2 rounded-sm border border-neutral-200 p-3">
              <input type="hidden" name="userId" value={selected.userId} />
              <input type="hidden" name="q" value={q} />
              <p className="text-sm font-semibold text-neutral-900">Списать</p>
              <div className="flex gap-2">
                <select name="type" className="h-9 flex-1 rounded-sm border border-neutral-200 px-2 text-sm">
                  <option value="TOP">ТОП</option>
                  <option value="URGENT">Срочно</option>
                </select>
                <input
                  name="quantity"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={1}
                  className="h-9 w-20 rounded-sm border border-neutral-200 px-2 text-sm"
                />
              </div>
              <button type="submit" className="mt-auto h-9 rounded-sm bg-danger-600 text-sm font-semibold text-white">
                Списать
              </button>
            </form>
          </div>

          <h3 className="mt-4 text-sm font-semibold text-neutral-900">История</h3>
          <ul className="mt-2 divide-y divide-neutral-100 text-sm">
            {selected.items.length === 0 ? (
              <li className="py-2 text-neutral-500">Начислений нет.</li>
            ) : (
              selected.items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {TYPE_LABEL[item.type] ?? item.type}: +{item.quantity}
                    {item.note ? ` — ${item.note}` : ''}
                  </span>
                  <span className="text-xs text-neutral-400">
                    {new Date(item.createdAt).toLocaleString('ru-RU')} · {item.source}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
      ) : null}

      <section className="rounded-sm border border-neutral-200 bg-white p-4">
        <h2 className="text-lg font-semibold text-neutral-900">Забрать у всех</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Обнуляет все доступные бонусы выбранного типа у всех аккаунтов. Действие необратимо.
        </p>
        <form action={revokeAll} className="mt-3 flex flex-wrap items-end gap-2">
          <select name="type" className="h-10 rounded-sm border border-neutral-200 px-2 text-sm">
            <option value="TOP">ТОП</option>
            <option value="URGENT">Срочно</option>
          </select>
          <button type="submit" className="h-10 rounded-sm bg-danger-600 px-4 text-sm font-semibold text-white">
            Забрать у всех
          </button>
        </form>
      </section>

      <section className="rounded-sm border border-neutral-200 bg-white p-4">
        <h2 className="text-lg font-semibold text-neutral-900">Выдать всем</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Начисление каждому неудалённому аккаунту. Для больших баз выполняется чанками по 500.
        </p>
        <form action={grantAll} className="mt-3 flex flex-wrap items-end gap-2">
          <select name="type" className="h-10 rounded-sm border border-neutral-200 px-2 text-sm">
            <option value="TOP">ТОП</option>
            <option value="URGENT">Срочно</option>
          </select>
          <input
            name="quantity"
            type="number"
            min={1}
            max={100}
            defaultValue={1}
            className="h-10 w-24 rounded-sm border border-neutral-200 px-2 text-sm"
          />
          <input
            name="note"
            placeholder="Комментарий"
            className="h-10 min-w-40 flex-1 rounded-sm border border-neutral-200 px-2 text-sm"
          />
          <button type="submit" className="h-10 rounded-sm bg-brand-red-500 px-4 text-sm font-semibold text-white">
            Выдать всем
          </button>
        </form>
      </section>
    </div>
  );
}
