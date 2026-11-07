// Пользователи: поиск, фильтр по статусу, блокировка/разблокировка, смена роли.
// Смена роли — только SUPERADMIN (по контракту ещё и MFA, которой пока нет).
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface UserItem {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  createdAt: string;
  lastSeenAt: string | null;
  listingsCount?: number;
  reviewsCount?: number;
}

interface ListResponse {
  items: UserItem[];
  page: { nextCursor: string | null; limit: number };
  counts?: Record<string, number>;
}

type StatusTab = 'ALL' | 'ACTIVE' | 'BANNED' | 'PENDING_EMAIL';

const TABS: ReadonlyArray<{ key: StatusTab; label: string }> = [
  { key: 'ALL', label: 'Все' },
  { key: 'ACTIVE', label: 'Активные' },
  { key: 'BANNED', label: 'Заблокированы' },
  { key: 'PENDING_EMAIL', label: 'Без почты' },
];

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Активен',
  BANNED: 'Заблокирован',
  PENDING_EMAIL: 'Почта не подтверждена',
  DELETED: 'Удалён',
};

const ROLE_ERROR_TEXT: Record<string, string> = {
  mfa_setup_required:
    'Сначала включите MFA в разделе «Безопасность»: без второго фактора смена ролей недоступна.',
  mfa_required: 'Введите код из приложения-аутентификатора рядом с ролью.',
  mfa_invalid: 'Неверный или уже использованный код MFA.',
  last_admin: 'Нельзя снять последнего администратора.',
  last_superadmin: 'Нельзя снять последнего суперадминистратора.',
  self_role_change: 'Нельзя менять роль самому себе.',
  forbidden: 'Недостаточно прав для смены роли.',
  role_failed: 'Не удалось изменить роль.',
};

const STATUS_CLASS: Record<string, string> = {
  ACTIVE: 'bg-success-100 text-success-800',
  BANNED: 'bg-danger-100 text-danger-800',
  PENDING_EMAIL: 'bg-warning-100 text-warning-800',
  DELETED: 'bg-neutral-100 text-neutral-600',
};

function usersHref(tab: StatusTab, q: string, cursor?: string): string {
  const params = new URLSearchParams();
  if (tab !== 'ALL') params.set('status', tab);
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);
  const qs = params.toString();
  return qs ? `/users?${qs}` : '/users';
}

async function banUser(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const reason = String(formData.get('reason') ?? '').trim();
  if (!id || !reason) return;
  await apiFetch(`/admin/users/${encodeURIComponent(id)}/ban`, {
    method: 'POST',
    json: { reason },
  });
  revalidatePath('/users');
}

async function changeRole(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  const role = String(formData.get('role') ?? '');
  const mfaCode = String(formData.get('mfaCode') ?? '').trim();
  if (!id || !role) return;

  const res = await apiFetch(`/admin/users/${encodeURIComponent(id)}/role`, {
    method: 'PATCH',
    json: { role },
    headers: mfaCode ? { 'x-mfa-code': mfaCode } : {},
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string } | null;
    redirect(`/users?roleError=${encodeURIComponent(body?.code ?? 'role_failed')}`);
  }
  revalidatePath('/users');
  redirect('/users?roleOk=1');
}

async function unbanUser(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  await apiFetch(`/admin/users/${encodeURIComponent(id)}/unban`, { method: 'POST', json: {} });
  revalidatePath('/users');
}

export default async function UsersAdminPage(props: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    cursor?: string;
    roleError?: string;
    roleOk?: string;
  }>;
}) {
  const session = await requireSession();
  const canManageRoles = session.role === 'SUPERADMIN';
  const sp = await props.searchParams;
  const activeTab: StatusTab = TABS.find((tab) => tab.key === sp.status)?.key ?? 'ALL';
  const q = (sp.q ?? '').trim();
  const cursor = sp.cursor;

  const params = new URLSearchParams({ limit: '25' });
  if (activeTab !== 'ALL') params.set('status', activeTab);
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);

  const res = await apiFetch(`/admin/users?${params.toString()}`);
  const data: ListResponse = res.ok
    ? ((await res.json()) as ListResponse)
    : { items: [], page: { nextCursor: null, limit: 25 } };

  const totalAll = Object.values(data.counts ?? {}).reduce((sum, value) => sum + value, 0);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Пользователи</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Поиск по email и имени, блокировка с причиной (пишется в audit-log).
          </p>
        </div>
        <form method="get" className="flex items-center gap-2">
          {activeTab !== 'ALL' ? <input type="hidden" name="status" value={activeTab} /> : null}
          <label htmlFor="user-search" className="sr-only">
            Поиск пользователей
          </label>
          <input
            id="user-search"
            name="q"
            defaultValue={q}
            placeholder="Email или имя"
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

      {sp.roleError ? (
        <p role="alert" className="rounded-sm bg-danger-50 px-4 py-3 text-sm text-danger-800">
          {ROLE_ERROR_TEXT[sp.roleError] ?? 'Не удалось изменить роль.'}
        </p>
      ) : null}
      {sp.roleOk ? (
        <p className="rounded-sm bg-success-50 px-4 py-3 text-sm text-success-800">
          Роль обновлена.
        </p>
      ) : null}

      {canManageRoles ? (
        <p className="text-sm text-neutral-500">
          Смена роли требует кода MFA. Если второй фактор ещё не настроен —{' '}
          <Link href="/security" className="font-medium text-brand-red-600 hover:underline">
            включите его в разделе «Безопасность»
          </Link>
          .
        </p>
      ) : null}

      <nav className="flex flex-wrap gap-2" aria-label="Фильтр по статусу">
        {TABS.map((tab) => {
          const count = tab.key === 'ALL' ? totalAll : (data.counts?.[tab.key] ?? 0);
          const active = tab.key === activeTab;
          return (
            <Link
              key={tab.key}
              href={usersHref(tab.key, q)}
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
            {q ? `По запросу «${q}» никого не нашли.` : 'Пользователей с таким статусом нет.'}
          </div>
        ) : (
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-3 py-2">Пользователь</th>
                <th className="px-3 py-2">Роль</th>
                <th className="px-3 py-2">Статус</th>
                <th className="px-3 py-2">Объявлений</th>
                <th className="px-3 py-2">Регистрация</th>
                <th className="px-3 py-2">Действие</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((user) => (
                <tr key={user.id} className="border-t border-neutral-100 align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium text-neutral-900">{user.name}</div>
                    <div className="text-xs text-neutral-500">{user.email}</div>
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-600">
                    {canManageRoles && user.id !== session.userId ? (
                      <form action={changeRole} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={user.id} />
                        <select
                          name="role"
                          defaultValue={user.role}
                          aria-label={`Роль ${user.email}`}
                          className="h-8 rounded-sm border border-neutral-200 px-1 text-xs"
                        >
                          <option value="USER">USER</option>
                          <option value="MODERATOR">MODERATOR</option>
                          <option value="ADMIN">ADMIN</option>
                          <option value="SUPERADMIN">SUPERADMIN</option>
                        </select>
                        <input
                          name="mfaCode"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder="Код MFA"
                          aria-label={`Код MFA для ${user.email}`}
                          className="h-8 w-24 rounded-sm border border-neutral-200 px-1 text-xs tabular-nums"
                        />
                        <button
                          type="submit"
                          className="rounded-sm border border-neutral-200 px-2 py-1 text-xs text-neutral-700 hover:bg-neutral-100"
                        >
                          ОК
                        </button>
                      </form>
                    ) : (
                      user.role
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-sm px-2 py-0.5 text-xs ${STATUS_CLASS[user.status] ?? 'bg-neutral-100 text-neutral-600'}`}
                    >
                      {STATUS_LABEL[user.status] ?? user.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 tabular-nums text-neutral-700">
                    {user.listingsCount ?? 0}
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-500">
                    {new Date(user.createdAt).toLocaleDateString('ru-RU')}
                  </td>
                  <td className="px-3 py-2">
                    {user.status === 'BANNED' ? (
                      <form action={unbanUser}>
                        <input type="hidden" name="id" value={user.id} />
                        <button
                          type="submit"
                          className="rounded-sm bg-brand-red-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-red-600"
                        >
                          Разблокировать
                        </button>
                      </form>
                    ) : (
                      <details className="group">
                        <summary className="cursor-pointer text-xs font-medium text-danger-700">
                          Заблокировать
                        </summary>
                        <form action={banUser} className="mt-2 flex flex-col gap-1">
                          <input type="hidden" name="id" value={user.id} />
                          <input
                            name="reason"
                            required
                            maxLength={1000}
                            placeholder="Причина блокировки"
                            className="h-9 w-full min-w-48 rounded-sm border border-neutral-200 px-2 text-xs"
                          />
                          <button
                            type="submit"
                            className="rounded-sm border border-danger-300 px-3 py-1.5 text-xs font-medium text-danger-700 hover:bg-danger-50"
                          >
                            Подтвердить бан
                          </button>
                        </form>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex items-center justify-between text-sm text-neutral-500">
        <span>Показано {data.items.length}</span>
        {data.page.nextCursor ? (
          <Link
            href={usersHref(activeTab, q, data.page.nextCursor)}
            className="rounded-sm border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 hover:bg-neutral-100"
          >
            Вперёд →
          </Link>
        ) : null}
      </div>
    </div>
  );
}
