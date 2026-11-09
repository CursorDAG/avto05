import { notFound } from 'next/navigation';

import { createTrim, deleteTrim, updateTrim } from '../../../../actions';
import {
  DRIVE_OPTIONS,
  FUEL_TYPE_OPTIONS,
  TRANSMISSION_OPTIONS,
  driveLabel,
  engineLabel,
  fuelTypeLabel,
  transmissionLabel,
  yearsLabel,
} from '../../../../labels';
import type { GenerationItem, TrimList } from '../../../../types';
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
} from '../../../../ui';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

const PAGE_SIZE = 100;

function hrefWith(
  brandId: string,
  modelId: string,
  generationId: string,
  q: string,
  offset: number,
): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (offset > 0) params.set('offset', String(offset));
  const search = params.toString();
  const base = `/catalog/${encodeURIComponent(brandId)}/${encodeURIComponent(
    modelId,
  )}/generations/${encodeURIComponent(generationId)}`;
  return search ? `${base}?${search}` : base;
}

export default async function CatalogTrimsPage(props: {
  params: Promise<{ brandId: string; modelId: string; generationId: string }>;
  searchParams: Promise<{ q?: string; offset?: string; ok?: string; error?: string }>;
}) {
  await requireSession();
  const { brandId, modelId, generationId } = await props.params;
  const sp = await props.searchParams;
  const q = (sp.q ?? '').trim();
  const parsedOffset = Number.parseInt(sp.offset ?? '0', 10);
  const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;

  const generationRes = await apiFetch(
    `/admin/catalog/generations/${encodeURIComponent(generationId)}`,
  );
  if (!generationRes.ok) notFound();
  const generation = (await generationRes.json()) as GenerationItem;
  if (generation.brandId !== brandId || generation.modelId !== modelId) notFound();

  const params = new URLSearchParams({
    generationId,
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
  if (q) params.set('q', q);
  const res = await apiFetch(`/admin/catalog/trims?${params.toString()}`);
  const data: TrimList = res.ok
    ? ((await res.json()) as TrimList)
    : { items: [], total: 0, limit: PAGE_SIZE, offset };

  const modelBase = `/catalog/${encodeURIComponent(brandId)}/${encodeURIComponent(modelId)}`;
  const base = `${modelBase}/generations/${encodeURIComponent(generationId)}`;

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumbs
        trail={[
          { href: '/catalog', label: 'Каталог' },
          { href: `/catalog/${encodeURIComponent(brandId)}`, label: generation.brandName },
          { href: modelBase, label: generation.modelName },
          { label: generation.name },
        ]}
      />

      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">
            {generation.modelName} {generation.name}{' '}
            <span className="text-neutral-400">
              {yearsLabel(generation.yearStart, generation.yearEnd)}
            </span>
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Комплектации поколения: название уникально в
            рамках поколения. Год выпуска и кузов берутся из
            объявления, здесь — двигатель, КПП и привод.
          </p>
        </div>
        <form method="get" action={base} className="flex items-center gap-2">
          <label htmlFor="trim-search" className="sr-only">
            Поиск комплектаций
          </label>
          <input
            id="trim-search"
            name="q"
            defaultValue={q}
            placeholder="Название комплектации"
            className={`${inputClass} w-48`}
          />
          <button type="submit" className={secondaryButtonClass}>
            Найти
          </button>
        </form>
      </header>

      <Flash ok={sp.ok} error={sp.error} />

      <CreatePanel summary="Добавить комплектацию">
        <form action={createTrim} className="flex flex-col gap-3">
          <input type="hidden" name="brandId" value={brandId} />
          <input type="hidden" name="modelId" value={modelId} />
          <input type="hidden" name="generationId" value={generationId} />
          <div className={formGridClass}>
            <label className={labelClass}>
              Название
              <input
                name="name"
                required
                maxLength={128}
                placeholder="Comfort 1.6 MT"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Объём двигателя, л
              <input
                name="engineVolume"
                type="number"
                step="0.1"
                min={0.1}
                max={20}
                placeholder="1.6"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Мощность, л.с.
              <input
                name="enginePower"
                type="number"
                min={1}
                max={2000}
                placeholder="106"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Топливо
              <select name="fuelType" required defaultValue="PETROL" className={inputClass}>
                {FUEL_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Коробка
              <select name="transmission" required defaultValue="MANUAL" className={inputClass}>
                {TRANSMISSION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Привод
              <select name="drive" required defaultValue="FWD" className={inputClass}>
                {DRIVE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button type="submit" className={`${primaryButtonClass} self-start`}>
            Добавить комплектацию
          </button>
        </form>
      </CreatePanel>

      <Card>
        {data.items.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">
            {q
              ? `По запросу «${q}» комплектаций нет.`
              : 'У поколения пока нет комплектаций — добавьте первую.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead className="bg-neutral-50">
                <tr>
                  <th className={thClass}>Комплектация</th>
                  <th className={thClass}>Двигатель</th>
                  <th className={thClass}>КПП / привод</th>
                  <th className={thClass}>Объявления</th>
                  <th className={thClass}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((trim) => (
                  <tr key={trim.id} className="border-t border-neutral-100">
                    <td className={tdClass}>
                      <div className="font-medium text-neutral-900">{trim.name}</div>
                      <div className="text-xs text-neutral-500">{fuelTypeLabel(trim.fuelType)}</div>
                    </td>
                    <td className={`${tdClass} whitespace-nowrap tabular-nums text-neutral-700`}>
                      {engineLabel(trim.engineVolume, trim.enginePower)}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-neutral-700`}>
                      {transmissionLabel(trim.transmission)} · {driveLabel(trim.drive)}
                    </td>
                    <td className={`${tdClass} tabular-nums text-neutral-700`}>
                      {trim.listingsCount}
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-col gap-2">
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-neutral-700">
                            Изменить
                          </summary>
                          <form action={updateTrim} className="mt-2 flex w-48 flex-col gap-2">
                            <input type="hidden" name="id" value={trim.id} />
                            <input type="hidden" name="brandId" value={brandId} />
                            <input type="hidden" name="modelId" value={modelId} />
                            <input type="hidden" name="generationId" value={generationId} />
                            <input
                              name="name"
                              defaultValue={trim.name}
                              required
                              maxLength={128}
                              aria-label={`Название комплектации ${trim.name}`}
                              className={inputClass}
                            />
                            <input
                              name="engineVolume"
                              type="number"
                              step="0.1"
                              min={0.1}
                              max={20}
                              defaultValue={trim.engineVolume ?? ''}
                              placeholder="Объём, л"
                              aria-label={`Объём двигателя ${trim.name}`}
                              className={inputClass}
                            />
                            <input
                              name="enginePower"
                              type="number"
                              min={1}
                              max={2000}
                              defaultValue={trim.enginePower ?? ''}
                              placeholder="Мощность, л.с."
                              aria-label={`Мощность двигателя ${trim.name}`}
                              className={inputClass}
                            />
                            <select
                              name="fuelType"
                              defaultValue={trim.fuelType}
                              aria-label={`Топливо ${trim.name}`}
                              className={inputClass}
                            >
                              {FUEL_TYPE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            <select
                              name="transmission"
                              defaultValue={trim.transmission}
                              aria-label={`Коробка ${trim.name}`}
                              className={inputClass}
                            >
                              {TRANSMISSION_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            <select
                              name="drive"
                              defaultValue={trim.drive}
                              aria-label={`Привод ${trim.name}`}
                              className={inputClass}
                            >
                              {DRIVE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            <button type="submit" className={primaryButtonClass}>
                              Сохранить
                            </button>
                          </form>
                        </details>
                        <details>
                          <summary className="w-fit cursor-pointer text-xs font-medium text-danger-700">
                            Удалить
                          </summary>
                          <form action={deleteTrim} className="mt-2">
                            <input type="hidden" name="id" value={trim.id} />
                            <input type="hidden" name="brandId" value={brandId} />
                            <input type="hidden" name="modelId" value={modelId} />
                            <input type="hidden" name="generationId" value={generationId} />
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
            ? hrefWith(brandId, modelId, generationId, q, Math.max(0, data.offset - PAGE_SIZE))
            : null
        }
        nextHref={
          data.offset + data.limit < data.total
            ? hrefWith(brandId, modelId, generationId, q, data.offset + PAGE_SIZE)
            : null
        }
      />
    </div>
  );
}
