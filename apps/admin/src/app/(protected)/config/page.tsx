// [phase-2.5 #1] Admin UI — Конфигурация (AdminConfig).
// [phase-2.5 #2] JWT-мост закрыт — fetch через apiFetch с Authorization.
import { revalidatePath } from 'next/cache';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface ConfigEntry {
  key: string;
  value: unknown;
  description: string | null;
  updatedById: string | null;
  updatedAt: string;
}

interface ListResponse {
  items: ConfigEntry[];
}

async function loadList(): Promise<ListResponse> {
  const res = await apiFetch(`/admin/config`);
  if (!res.ok) return { items: [] };
  return (await res.json()) as ListResponse;
}

function parseValue(raw: string, type: 'boolean' | 'number' | 'string' | 'json'): unknown {
  switch (type) {
    case 'boolean':
      return raw === 'true';
    case 'number':
      return Number(raw);
    case 'json':
      try {
        return JSON.parse(raw) as unknown;
      } catch {
        return raw;
      }
    default:
      return raw;
  }
}

function inferType(value: unknown): 'boolean' | 'number' | 'string' | 'json' {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string') return 'string';
  return 'json';
}

async function updateEntry(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const key = String(formData.get('key') ?? '');
  const type = String(formData.get('type') ?? 'string') as 'boolean' | 'number' | 'string' | 'json';
  const raw = String(formData.get('value') ?? '');
  if (!key) return;
  const value = parseValue(raw, type);
  await apiFetch(`/admin/config`, {
    method: 'PATCH',
    json: { entries: [{ key, value }] },
  });
  revalidatePath('/config');
}

export default async function ConfigPage() {
  await requireSession();
  const list = await loadList();

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-baseline justify-between">
        <h2 className="text-2xl font-bold text-neutral-900">Runtime-конфигурация</h2>
        <p className="text-sm text-neutral-500">
          Ключи модерации и антифрода. ENV — initial-default, БД — runtime источник.
        </p>
      </header>

      <div className="overflow-hidden rounded border border-neutral-200 bg-white">
        {list.items.length === 0 ? (
          <div className="p-6 text-sm text-neutral-500">
            Пусто. Прогоните <code>pnpm seed:dev</code> или добавьте записи через API.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-3 py-2">Ключ</th>
                <th className="px-3 py-2">Значение</th>
                <th className="px-3 py-2">Описание</th>
                <th className="px-3 py-2">Обновлено</th>
                <th className="px-3 py-2">Действие</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((item) => {
                const type = inferType(item.value);
                const display =
                  type === 'json' ? JSON.stringify(item.value) : String(item.value);
                return (
                  <tr key={item.key} className="border-t border-neutral-100 align-top">
                    <td className="px-3 py-2 font-mono text-xs">{item.key}</td>
                    <td className="px-3 py-2">
                      <form
                        action={updateEntry}
                        className="flex items-center gap-2"
                      >
                        <input type="hidden" name="key" value={item.key} />
                        <input type="hidden" name="type" value={type} />
                        {type === 'boolean' ? (
                          <select
                            name="value"
                            defaultValue={display}
                            className="h-9 rounded border border-neutral-200 px-2 text-sm"
                          >
                            <option value="true">true</option>
                            <option value="false">false</option>
                          </select>
                        ) : (
                          <input
                            name="value"
                            defaultValue={display}
                            type={type === 'number' ? 'number' : 'text'}
                            className="h-9 w-44 rounded border border-neutral-200 px-2 text-sm"
                          />
                        )}
                        <button
                          type="submit"
                          className="rounded bg-brand-red-500 px-3 py-1 text-xs font-medium text-white"
                        >
                          Сохранить
                        </button>
                      </form>
                    </td>
                    <td className="px-3 py-2 text-neutral-700">{item.description}</td>
                    <td className="px-3 py-2 text-xs text-neutral-500">
                      {new Date(item.updatedAt).toLocaleString('ru-RU')}
                    </td>
                    <td className="px-3 py-2 text-xs text-neutral-400">
                      {item.updatedById ?? '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
