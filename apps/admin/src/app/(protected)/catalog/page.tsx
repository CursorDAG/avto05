import Link from 'next/link';

import { createBrand, deleteBrand, updateBrand } from './actions';
import type { BrandList } from './types';
import {
  Card,
  CreatePanel,
  Flash,
  ListFooter,
  dangerButtonClass,
  formGridClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
  tableClass,
  tdClass,
  thClass,
} from './ui';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

const PAGE_SIZE = 50;

function hrefWith(q: string, offset: number): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (offset > 0) params.set('offset', String(offset));
  const search = params.toString();
  return search ? `/catalog?${search}` : '/catalog';
}

export default async function CatalogBrandsPage(props: {
  searchParams: Promise<{ q?: string; offset?: string; ok?: string; error?: string }>;
}) {
  await requireSession();
  const sp = await props.searchParams;
  const q = (sp.q ?? '').trim();
  const parsedOffset = Number.parseInt(sp.offset ?? '0', 10);
  const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (q) params.set('q', q);
  const res = await apiFetch(`/admin/catalog/brands?${params.toString()}`);
  const data: BrandList = res.ok
    ? ((await res.json()) as BrandList)
    : { items: [], total: 0, limit: PAGE_SIZE, offset };

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Каталог: бренды</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Марки для фильтров и объявлений. Модели,
            поколения и комплектации — внутри бренда.
          </p>
        </div>
        <form method="get" action="/catalog" className="flex items-center gap-2">
          <label htmlFor="brand-search" className="sr-only">
            Поиск брендов
          </label>
          <input
            id="brand-search"
            name="q"
            defaultValue={q}
            placeholder="Название или slug"
            className={`${inputClass} w-48`}
          />
          <button type="submit" className={secondaryButtonClass}>
            Найти
          </button>
        </form>
      </header>

      <Flash ok={sp.ok} error={sp.error} />

      <CreatePanel summary="Добавить бренд">
        <form action={createBrand} className="flex flex-col gap-3">
          <div className={formGridClass}>
            <label className={labelClass}>
              Название
              <input
                name="name"
                required
                maxLength={128}
                placeholder="LADA"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Slug
              <input
                name="slug"
                required
                maxLength={64}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                placeholder="lada"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Логотип (URL)
              <input
                name="logoUrl"
                type="url"
                maxLength={2048}
                placeholder="https://…"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Порядок сортировки
              <input
                name="sortOrder"
                type="number"
                min={-1000}
                max={1000}
                defaultValue={0}
                className={inputClass}
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input type="checkbox" name="popular" className="h-4 w-4 accent-brand-red-500" />
            Популярная марка (выше в фильтрах)
          </label>
          <button type="submit" className={`${primaryButtonClass} self-start`}>
            Добавить бренд
          </button>
        </form>
      </CreatePanel>

      <Card>
        {data.items.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">
            {q
              ? `По запросу «${q}» брендов нет.`
              : 'Брендов пока нет — добавьте первый.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead className="bg-neutral-50">
                <tr>
                  <th className={thClass}>Бренд</th>
                  <th className={thClass}>Модели</th>
                  <th className={thClass}>Объявления</th>
                  <th className={thClass}>Сортировка</th>
                  <th className={thClass}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((brand) => (
                  <tr key={brand.id} className="border-t border-neutral-100">
                    <td className={tdClass}>
                      <div className="font-medium text-neutral-900">{brand.name}</div>
                      <div className="text-xs text-neutral-500">/{brand.slug}</div>
                    </td>
                    <td className={`${tdClass} tabular-nums text-neutral-700`}>
                      {brand.modelsCount}
                    </td>
                    <td className={`${tdClass} tabular-nums text-neutral-700`}>
                      {brand.listingsCount}
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-col gap-1 text-xs text-neutral-600">
                        <span>порядок: {brand.sortOrder}</span>
                        {brand.popular ? (
                          <span className="w-fit rounded-sm bg-warning-100 px-1.5 py-0.5 text-warning-800">
                            популярная
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-col gap-2">
                        <Link
                          href={`/catalog/${brand.id}`}
                          className="text-sm font-medium text-brand-red-600 hover:underline"
                        >
                          Модели →
                        </Link>
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-neutral-700">
                            Изменить
                          </summary>
                          <form action={updateBrand} className="mt-2 flex w-48 flex-col gap-2">
                            <input type="hidden" name="id" value={brand.id} />
                            <input
                              name="name"
                              defaultValue={brand.name}
                              required
                              maxLength={128}
                              aria-label={`Название бренда ${brand.slug}`}
                              className={inputClass}
                            />
                            <input
                              name="slug"
                              defaultValue={brand.slug}
                              required
                              maxLength={64}
                              pattern="[a-z0-9]+(-[a-z0-9]+)*"
                              aria-label={`Slug бренда ${brand.slug}`}
                              className={inputClass}
                            />
                            <input
                              name="logoUrl"
                              type="url"
                              defaultValue={brand.logoUrl ?? ''}
                              maxLength={2048}
                              placeholder="Логотип (URL)"
                              aria-label={`Логотип бренда ${brand.slug}`}
                              className={inputClass}
                            />
                            <input
                              name="sortOrder"
                              type="number"
                              min={-1000}
                              max={1000}
                              defaultValue={brand.sortOrder}
                              aria-label={`Порядок сортировки ${brand.slug}`}
                              className={inputClass}
                            />
                            <label className="flex items-center gap-2 text-xs text-neutral-600">
                              <input
                                type="checkbox"
                                name="popular"
                                defaultChecked={brand.popular}
                                className="h-4 w-4 accent-brand-red-500"
                              />
                              Популярная
                            </label>
                            <button type="submit" className={primaryButtonClass}>
                              Сохранить
                            </button>
                          </form>
                        </details>
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-danger-700">
                            Удалить
                          </summary>
                          <form action={deleteBrand} className="mt-2">
                            <input type="hidden" name="id" value={brand.id} />
                            <button type="submit" className={`${dangerButtonClass} h-8 text-xs`}>
                              Подтвердить удаление
                            </button>
                          </form>
                        </details>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ListFooter
        total={data.total}
        limit={data.limit}
        offset={data.offset}
        prevHref={data.offset > 0 ? hrefWith(q, Math.max(0, data.offset - PAGE_SIZE)) : null}
        nextHref={
          data.offset + data.limit < data.total ? hrefWith(q, data.offset + PAGE_SIZE) : null
        }
      />
    </div>
  );
}
