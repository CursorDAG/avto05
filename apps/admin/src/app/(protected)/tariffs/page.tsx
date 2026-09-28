// [phase-2.5 #2] Через apiFetch — теперь list через /admin/tariffs (видны
// неактивные), CRUD через Authorization: Bearer, retry-on-401 встроен.
import { revalidatePath } from 'next/cache';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

interface TariffItem {
  id: string;
  code: string;
  name: string;
  priceRub: number;
  durationDays: number | null;
  features: {
    kind: string;
    promotionDays?: number;
    dealer?: { activeListingsLimit: number; premiumPerMonth: number };
  };
  isActive: boolean;
}

async function loadTariffs(): Promise<TariffItem[]> {
  const res = await apiFetch(`/admin/tariffs`);
  if (!res.ok) return [];
  const json = (await res.json()) as { items: TariffItem[] };
  return json.items;
}

async function deleteTariff(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  await apiFetch(`/admin/tariffs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  revalidatePath('/tariffs');
}

async function createTariff(formData: FormData): Promise<void> {
  'use server';
  await requireSession();
  const kind = String(formData.get('kind') ?? '');
  if (!kind) return;
  const body = {
    code: String(formData.get('code') ?? ''),
    name: String(formData.get('name') ?? ''),
    priceRub: Number(formData.get('priceRub') ?? 0),
    durationDays: Number(formData.get('durationDays') ?? 0) || null,
    features:
      kind === 'DEALER'
        ? {
            kind: 'DEALER',
            dealer: {
              activeListingsLimit: Number(formData.get('activeListingsLimit') ?? 0),
              premiumPerMonth: Number(formData.get('premiumPerMonth') ?? 0),
            },
          }
        : { kind, promotionDays: Number(formData.get('promotionDays') ?? 0) || undefined },
    isActive: true,
  };
  await apiFetch(`/admin/tariffs`, { method: 'POST', json: body });
  revalidatePath('/tariffs');
}

function formatRub(n: number): string {
  return `${n.toLocaleString('ru-RU')} ₽`;
}

export default async function TariffsAdminPage() {
  await requireSession();
  const items = await loadTariffs();

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h2 className="text-2xl font-bold text-neutral-900">Тарифы</h2>
        <p className="mt-1 text-sm text-neutral-500">
          BOOST / TOP / PREMIUM — продвижение объявлений. DEALER — пакеты для дилеров (лимиты).
          Денежные суммы — в рублях, целые. Подробности контракта: см. <code>/docs</code> (Swagger).
        </p>
      </header>

      <section className="overflow-hidden rounded-md border border-neutral-200 bg-white">
        <table className="w-full table-fixed text-sm">
          <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="px-4 py-2">Код</th>
              <th className="px-4 py-2">Название</th>
              <th className="px-4 py-2">Тип</th>
              <th className="px-4 py-2">Цена</th>
              <th className="px-4 py-2">Длительность</th>
              <th className="px-4 py-2">Активен</th>
              <th className="px-4 py-2 w-24" />
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-neutral-500">
                  Тарифов пока нет. Добавьте первый ниже.
                </td>
              </tr>
            ) : (
              items.map((t) => (
                <tr key={t.id} className="border-t border-neutral-200">
                  <td className="px-4 py-2 font-mono">{t.code}</td>
                  <td className="px-4 py-2">{t.name}</td>
                  <td className="px-4 py-2 text-neutral-500">{t.features.kind}</td>
                  <td className="px-4 py-2 tabular-nums">{formatRub(t.priceRub)}</td>
                  <td className="px-4 py-2 tabular-nums">{t.durationDays ?? '—'}</td>
                  <td className="px-4 py-2">{t.isActive ? 'да' : 'нет'}</td>
                  <td className="px-4 py-2">
                    <form action={deleteTariff}>
                      <input type="hidden" name="id" value={t.id} />
                      <button
                        type="submit"
                        className="text-xs text-danger underline-offset-2 hover:underline"
                      >
                        Удалить
                      </button>
                    </form>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <section className="rounded-md border border-neutral-200 bg-white p-6">
        <h3 className="text-base font-semibold text-neutral-900">Создать тариф</h3>
        <form action={createTariff} className="mt-4 grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">Код (UPPER_SNAKE_CASE)</span>
            <input
              name="code"
              required
              className="rounded-sm border border-neutral-300 px-3 py-2 font-mono text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">Название</span>
            <input
              name="name"
              required
              className="rounded-sm border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">Тип (kind)</span>
            <select
              name="kind"
              required
              className="rounded-sm border border-neutral-300 px-3 py-2 text-sm"
            >
              <option value="BOOST">BOOST</option>
              <option value="TOP">TOP</option>
              <option value="PREMIUM">PREMIUM</option>
              <option value="DEALER">DEALER</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">Цена, ₽ (целое)</span>
            <input
              type="number"
              name="priceRub"
              min={0}
              required
              className="rounded-sm border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">Длительность тарифа, дн.</span>
            <input
              type="number"
              name="durationDays"
              min={0}
              className="rounded-sm border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">promotionDays (BOOST/TOP/PREMIUM)</span>
            <input
              type="number"
              name="promotionDays"
              min={0}
              className="rounded-sm border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">DEALER: активных объявлений</span>
            <input
              type="number"
              name="activeListingsLimit"
              min={0}
              className="rounded-sm border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-neutral-500">DEALER: премиумов в месяц</span>
            <input
              type="number"
              name="premiumPerMonth"
              min={0}
              className="rounded-sm border border-neutral-300 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className="col-span-2 mt-2 rounded-sm bg-brand-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-red-600"
          >
            Создать
          </button>
        </form>
      </section>
    </div>
  );
}
