import Link from 'next/link';
import { notFound } from 'next/navigation';

import { createModel, deleteModel, updateModel } from '../actions';
import { BODY_TYPE_OPTIONS, bodyTypeLabel } from '../labels';
import type { BrandItem, ModelList } from '../types';
import {
  Breadcrumbs,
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
} from '../ui';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

const PAGE_SIZE = 100;

function hrefWith(brandId: string, q: string, offset: number): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (offset > 0) params.set('offset', String(offset));
  const search = params.toString();
  const base = `/catalog/${encodeURIComponent(brandId)}`;
  return search ? `${base}?${search}` : base;
}

export default async function CatalogModelsPage(props: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ q?: string; offset?: string; ok?: string; error?: string }>;
}) {
  await requireSession();
  const { brandId } = await props.params;
  const sp = await props.searchParams;
  const q = (sp.q ?? '').trim();
  const parsedOffset = Number.parseInt(sp.offset ?? '0', 10);
  const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;

  const brandRes = await apiFetch(`/admin/catalog/brands/${encodeURIComponent(brandId)}`);
  if (!brandRes.ok) notFound();
  const brand = (await brandRes.json()) as BrandItem;

  const params = new URLSearchParams({
    brandId,
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
  if (q) params.set('q', q);
  const res = await apiFetch(`/admin/catalog/models?${params.toString()}`);
  const data: ModelList = res.ok
    ? ((await res.json()) as ModelList)
    : { items: [], total: 0, limit: PAGE_SIZE, offset };

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumbs trail={[{ href: '/catalog', label: 'Каталог' }, { label: brand.name }]} />

      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">
            {brand.name} <span className="text-neutral-400">/{brand.slug}</span>
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Модели бренда: slug уникален внутри бренда.
            Поколения и комплектации — на странице модели.
          </p>
        </div>
        <form method="get" action={`/catalog/${brand.id}`} className="flex items-center gap-2">
          <label htmlFor="model-search" className="sr-only">
            Поиск моделей
          </label>
          <input
            id="model-search"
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

      <CreatePanel summary="Добавить модель">
        <form action={createModel} className="flex flex-col gap-3">
          <input type="hidden" name="brandId" value={brand.id} />
          <div className={formGridClass}>
            <label className={labelClass}>
              Название
              <input
                name="name"
                required
                maxLength={128}
                placeholder="Granta"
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
                placeholder="granta"
                className={inputClass}
              />
            </label>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-medium text-neutral-500">Типы кузова</legend>
            <div className="flex flex-wrap gap-3">
              {BODY_TYPE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex items-center gap-1 text-sm text-neutral-700"
                >
                  <input
                    type="checkbox"
                    name="bodyTypes"
                    value={option.value}
                    className="h-4 w-4 accent-brand-red-500"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className={`${primaryButtonClass} self-start`}>
            Добавить модель
          </button>
        </form>
      </CreatePanel>

      <Card>
        {data.items.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">
            {q
              ? `По запросу «${q}» моделей нет.`
              : 'У бренда пока нет моделей — добавьте первую.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead className="bg-neutral-50">
                <tr>
                  <th className={thClass}>Модель</th>
                  <th className={thClass}>Кузова</th>
                  <th className={thClass}>Поколения</th>
                  <th className={thClass}>Объявления</th>
                  <th className={thClass}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((model) => (
                  <tr key={model.id} className="border-t border-neutral-100">
                    <td className={tdClass}>
                      <div className="font-medium text-neutral-900">{model.name}</div>
                      <div className="text-xs text-neutral-500">/{model.slug}</div>
                    </td>
                    <td className={tdClass}>
                      <div className="flex max-w-48 flex-wrap gap-1">
                        {model.bodyTypes.length === 0 ? (
                          <span className="text-xs text-neutral-400">—</span>
                        ) : (
                          model.bodyTypes.map((bodyType) => (
                            <span
                              key={bodyType}
                              className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-600"
                            >
                              {bodyTypeLabel(bodyType)}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className={`${tdClass} tabular-nums text-neutral-700`}>
                      {model.generationsCount}
                    </td>
                    <td className={`${tdClass} tabular-nums text-neutral-700`}>
                      {model.listingsCount}
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-col gap-2">
                        <Link
                          href={`/catalog/${model.brandId}/${model.id}`}
                          className="text-sm font-medium text-brand-red-600 hover:underline"
                        >
                          Поколения →
                        </Link>
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-neutral-700">
                            Изменить
                          </summary>
                          <form action={updateModel} className="mt-2 flex w-48 flex-col gap-2">
                            <input type="hidden" name="id" value={model.id} />
                            <input type="hidden" name="brandId" value={model.brandId} />
                            <input
                              name="name"
                              defaultValue={model.name}
                              required
                              maxLength={128}
                              aria-label={`Название модели ${model.slug}`}
                              className={inputClass}
                            />
                            <input
                              name="slug"
                              defaultValue={model.slug}
                              required
                              maxLength={64}
                              pattern="[a-z0-9]+(-[a-z0-9]+)*"
                              aria-label={`Slug модели ${model.slug}`}
                              className={inputClass}
                            />
                            <div className="flex flex-col gap-1">
                              {BODY_TYPE_OPTIONS.map((option) => (
                                <label
                                  key={option.value}
                                  className="flex items-center gap-1 text-xs text-neutral-600"
                                >
                                  <input
                                    type="checkbox"
                                    name="bodyTypes"
                                    value={option.value}
                                    defaultChecked={model.bodyTypes.includes(option.value)}
                                    className="h-4 w-4 accent-brand-red-500"
                                  />
                                  {option.label}
                                </label>
                              ))}
                            </div>
                            <button type="submit" className={primaryButtonClass}>
                              Сохранить
                            </button>
                          </form>
                        </details>
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-danger-700">
                            Удалить
                          </summary>
                          <form action={deleteModel} className="mt-2">
                            <input type="hidden" name="id" value={model.id} />
                            <input type="hidden" name="brandId" value={model.brandId} />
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
        prevHref={
          data.offset > 0 ? hrefWith(brand.id, q, Math.max(0, data.offset - PAGE_SIZE)) : null
        }
        nextHref={
          data.offset + data.limit < data.total
            ? hrefWith(brand.id, q, data.offset + PAGE_SIZE)
            : null
        }
      />
    </div>
  );
}
