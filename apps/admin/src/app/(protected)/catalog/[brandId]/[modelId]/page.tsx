import Link from 'next/link';
import { notFound } from 'next/navigation';

import { createGeneration, deleteGeneration, updateGeneration } from '../../actions';
import { yearsLabel } from '../../labels';
import type { GenerationList, ModelItem } from '../../types';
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
} from '../../ui';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

const PAGE_SIZE = 50;

function hrefWith(brandId: string, modelId: string, q: string, offset: number): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (offset > 0) params.set('offset', String(offset));
  const search = params.toString();
  const base = `/catalog/${encodeURIComponent(brandId)}/${encodeURIComponent(modelId)}`;
  return search ? `${base}?${search}` : base;
}

export default async function CatalogGenerationsPage(props: {
  params: Promise<{ brandId: string; modelId: string }>;
  searchParams: Promise<{ q?: string; offset?: string; ok?: string; error?: string }>;
}) {
  await requireSession();
  const { brandId, modelId } = await props.params;
  const sp = await props.searchParams;
  const q = (sp.q ?? '').trim();
  const parsedOffset = Number.parseInt(sp.offset ?? '0', 10);
  const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;

  const modelRes = await apiFetch(`/admin/catalog/models/${encodeURIComponent(modelId)}`);
  if (!modelRes.ok) notFound();
  const model = (await modelRes.json()) as ModelItem;
  if (model.brandId !== brandId) notFound();

  const params = new URLSearchParams({
    modelId,
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
  if (q) params.set('q', q);
  const res = await apiFetch(`/admin/catalog/generations?${params.toString()}`);
  const data: GenerationList = res.ok
    ? ((await res.json()) as GenerationList)
    : { items: [], total: 0, limit: PAGE_SIZE, offset };
  const base = `/catalog/${encodeURIComponent(brandId)}/${encodeURIComponent(modelId)}`;

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumbs
        trail={[
          { href: '/catalog', label: 'Каталог' },
          { href: `/catalog/${encodeURIComponent(brandId)}`, label: model.brandName },
          { label: model.name },
        ]}
      />

      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">
            {model.brandName} {model.name} <span className="text-neutral-400">/{model.slug}</span>
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Поколения модели — названия уникальны в рамках
            модели. Комплектации — внутри поколения.
          </p>
        </div>
        <form method="get" action={base} className="flex items-center gap-2">
          <label htmlFor="generation-search" className="sr-only">
            Поиск поколений
          </label>
          <input
            id="generation-search"
            name="q"
            defaultValue={q}
            placeholder="Название поколения"
            className={`${inputClass} w-48`}
          />
          <button type="submit" className={secondaryButtonClass}>
            Найти
          </button>
        </form>
      </header>

      <Flash ok={sp.ok} error={sp.error} />

      <CreatePanel summary="Добавить поколение">
        <form action={createGeneration} className="flex flex-col gap-3">
          <input type="hidden" name="brandId" value={brandId} />
          <input type="hidden" name="modelId" value={modelId} />
          <div className={formGridClass}>
            <label className={labelClass}>
              Название
              <input
                name="name"
                required
                maxLength={128}
                placeholder="I рестайлинг"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Год начала
              <input
                name="yearStart"
                type="number"
                required
                min={1950}
                max={2027}
                placeholder="2018"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Год окончания (пусто — выпускается)
              <input
                name="yearEnd"
                type="number"
                min={1950}
                max={2027}
                placeholder="2024"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Фото (URL)
              <input
                name="imageUrl"
                type="url"
                maxLength={2048}
                placeholder="https://…"
                className={inputClass}
              />
            </label>
          </div>
          <button type="submit" className={`${primaryButtonClass} self-start`}>
            Добавить поколение
          </button>
        </form>
      </CreatePanel>

      <Card>
        {data.items.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">
            {q
              ? `По запросу «${q}» поколений нет.`
              : 'У модели пока нет поколений — добавьте первое.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead className="bg-neutral-50">
                <tr>
                  <th className={thClass}>Поколение</th>
                  <th className={thClass}>Годы</th>
                  <th className={thClass}>Комплектации</th>
                  <th className={thClass}>Объявления</th>
                  <th className={thClass}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((generation) => (
                  <tr key={generation.id} className="border-t border-neutral-100">
                    <td className={tdClass}>
                      <div className="font-medium text-neutral-900">{generation.name}</div>
                      {generation.imageUrl ? (
                        <a
                          href={generation.imageUrl}
                          className="text-xs text-brand-red-600 hover:underline"
                          rel="noreferrer"
                          target="_blank"
                        >
                          фото
                        </a>
                      ) : (
                        <span className="text-xs text-neutral-400">без фото</span>
                      )}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap tabular-nums text-neutral-700`}>
                      {yearsLabel(generation.yearStart, generation.yearEnd)}
                    </td>
                    <td className={`${tdClass} tabular-nums text-neutral-700`}>
                      {generation.trimsCount}
                    </td>
                    <td className={`${tdClass} tabular-nums text-neutral-700`}>
                      {generation.listingsCount}
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-col gap-2">
                        <Link
                          href={`${base}/generations/${generation.id}`}
                          className="text-sm font-medium text-brand-red-600 hover:underline"
                        >
                          Комплектации →
                        </Link>
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-neutral-700">
                            Изменить
                          </summary>
                          <form action={updateGeneration} className="mt-2 flex w-48 flex-col gap-2">
                            <input type="hidden" name="id" value={generation.id} />
                            <input type="hidden" name="brandId" value={generation.brandId} />
                            <input type="hidden" name="modelId" value={generation.modelId} />
                            <input
                              name="name"
                              defaultValue={generation.name}
                              required
                              maxLength={128}
                              aria-label={`Название поколения ${generation.name}`}
                              className={inputClass}
                            />
                            <input
                              name="yearStart"
                              type="number"
                              required
                              min={1950}
                              max={2027}
                              defaultValue={generation.yearStart}
                              aria-label={`Год начала ${generation.name}`}
                              className={inputClass}
                            />
                            <input
                              name="yearEnd"
                              type="number"
                              min={1950}
                              max={2027}
                              defaultValue={generation.yearEnd ?? ''}
                              placeholder="Год окончания"
                              aria-label={`Год окончания ${generation.name}`}
                              className={inputClass}
                            />
                            <input
                              name="imageUrl"
                              type="url"
                              defaultValue={generation.imageUrl ?? ''}
                              maxLength={2048}
                              placeholder="Фото (URL)"
                              aria-label={`Фото поколения ${generation.name}`}
                              className={inputClass}
                            />
                            <button type="submit" className={primaryButtonClass}>
                              Сохранить
                            </button>
                          </form>
                        </details>
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-danger-700">
                            Удалить
                          </summary>
                          <form action={deleteGeneration} className="mt-2">
                            <input type="hidden" name="id" value={generation.id} />
                            <input type="hidden" name="brandId" value={generation.brandId} />
                            <input type="hidden" name="modelId" value={generation.modelId} />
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
          data.offset > 0
            ? hrefWith(brandId, modelId, q, Math.max(0, data.offset - PAGE_SIZE))
            : null
        }
        nextHref={
          data.offset + data.limit < data.total
            ? hrefWith(brandId, modelId, q, data.offset + PAGE_SIZE)
            : null
        }
      />
    </div>
  );
}
