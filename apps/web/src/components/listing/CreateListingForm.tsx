'use client';

import type { BrandDto, CategoryDto, ModelDto, RegionDto } from '@avto05/types';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  cn,
} from '@avto05/ui';
import { CreateListingRequest } from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { CityCombobox } from './CityCombobox';

import { catalogApi } from '@/lib/api/catalog';
import { ApiError } from '@/lib/api/client';
import { listingsApi } from '@/lib/api/listings';
import { getAccessToken } from '@/lib/api/token-store';
import { mapApiErrorToI18n } from '@/lib/error-i18n';


type FormValues = z.infer<typeof CreateListingRequest>;

const BODY_TYPES = [
  'SEDAN',
  'HATCHBACK',
  'WAGON',
  'SUV',
  'COUPE',
  'CABRIO',
  'PICKUP',
  'MINIVAN',
  'LIFTBACK',
  'CROSSOVER',
  'LIMO',
] as const;

const FUEL_TYPES = ['PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'GAS_LPG', 'GAS_CNG'] as const;
const TRANSMISSIONS = ['MANUAL', 'AUTOMATIC', 'ROBOT', 'CVT'] as const;
const DRIVES = ['FWD', 'RWD', 'AWD'] as const;
const CONDITIONS = ['NEW', 'USED', 'DAMAGED'] as const;
const CURRENCIES = ['RUB', 'USD', 'EUR'] as const;

const DEFAULT_REGION_ISO = 'RU-DA';

const FIELD_PATH_MAP: Record<string, keyof FormValues> = {
  title: 'title',
  description: 'description',
  price: 'price',
  brandId: 'brandId',
  modelId: 'modelId',
  regionId: 'regionId',
  cityId: 'cityId',
  year: 'year',
  mileage: 'mileage',
  bodyType: 'bodyType',
  fuelType: 'fuelType',
  transmission: 'transmission',
  drive: 'drive',
  condition: 'condition',
  color: 'color',
};

const selectClass = cn(
  'flex h-10 w-full rounded-md border bg-white px-3 text-base text-neutral-900',
  'transition-colors duration-micro',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400',
);

const textareaClass = cn(
  'flex min-h-[140px] w-full rounded-md border bg-white px-3 py-2 text-base text-neutral-900',
  'placeholder:text-neutral-400',
  'transition-colors duration-micro',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400',
);

function fieldBorder(invalid: boolean | undefined): string {
  return invalid ? 'border-danger' : 'border-neutral-200';
}

export function CreateListingForm() {
  const t = useTranslations('listing.create');
  const tc = useTranslations('auth.common');
  const tBody = useTranslations('listing.create.enum.bodyType');
  const tFuel = useTranslations('listing.create.enum.fuelType');
  const tTrans = useTranslations('listing.create.enum.transmission');
  const tDrive = useTranslations('listing.create.enum.drive');
  const tCond = useTranslations('listing.create.enum.condition');

  const router = useRouter();

  const [authChecked, setAuthChecked] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [models, setModels] = useState<ModelDto[]>([]);
  const [regions, setRegions] = useState<RegionDto[]>([]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(CreateListingRequest),
    defaultValues: {
      currency: 'RUB',
      customsCleared: true,
      isNegotiable: false,
      isExchange: false,
      attributes: {},
    },
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = getAccessToken();
    if (!token) {
      router.replace(`/login?next=${encodeURIComponent('/listing/new')}`);
      return;
    }
    setAuthChecked(true);
  }, [router]);

  useEffect(() => {
    if (!authChecked) return;
    let cancelled = false;
    Promise.all([catalogApi.categories(), catalogApi.brands(), catalogApi.regions()])
      .then(([cats, brs, regs]) => {
        if (cancelled) return;
        setCategories(cats.items);
        setBrands(brs.items);
        setRegions(regs.items);
        const def = regs.items.find((r) => r.iso === DEFAULT_REGION_ISO);
        if (def) {
          setValue('regionId', def.id, { shouldDirty: false, shouldValidate: false });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setServerError(tc('errorGeneric'));
      });
    return () => {
      cancelled = true;
    };
  }, [authChecked, setValue, tc]);

  const brandId = watch('brandId');
  const regionId = watch('regionId');
  const cityId = watch('cityId');
  const vehicleAccounting = watch('vehicleAccounting');

  useEffect(() => {
    if (!brandId) {
      setModels([]);
      return;
    }
    let cancelled = false;
    catalogApi
      .models(brandId)
      .then((res) => {
        if (!cancelled) setModels(res.items);
      })
      .catch(() => {
        if (!cancelled) setModels([]);
      });
    setValue('modelId', '' as never, { shouldValidate: false });
    return () => {
      cancelled = true;
    };
  }, [brandId, setValue]);

  async function onSubmit(values: FormValues): Promise<void> {
    setServerError(null);
    try {
      const created = await listingsApi.create(values);
      const target = created.shortId ? `/listing/${created.shortId}` : '/me';
      router.push(target);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.problem.errors && err.problem.errors.length > 0) {
        let hadField = false;
        for (const e of err.problem.errors) {
          const key = FIELD_PATH_MAP[e.path];
          if (key) {
            setError(key, { type: e.code, message: e.message });
            hadField = true;
          }
        }
        if (!hadField) {
          setServerError(err.problem.detail ?? err.problem.title);
        }
        return;
      }
      setServerError(tc(mapApiErrorToI18n(err)));
    }
  }

  if (!authChecked) {
    return (
      <Card className="shadow-md">
        <CardContent>
          <p className="py-6 text-sm text-neutral-600">{t('loading')}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-8" onSubmit={handleSubmit(onSubmit)} noValidate>
          <p className="rounded-md border border-brand-red-500/20 bg-brand-red-500/5 p-3 text-sm text-neutral-700">
            {t('draftHint')}
          </p>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.category')}
            </h2>

            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-700">{t('field.categoryId')}</span>
              <select
                className={cn(selectClass, fieldBorder(!!errors.categoryId))}
                aria-invalid={errors.categoryId ? true : undefined}
                {...register('categoryId')}
                defaultValue=""
              >
                <option value="" disabled>
                  {t('placeholder.select')}
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.categoryId ? (
                <span className="text-xs text-danger">{errors.categoryId.message}</span>
              ) : null}
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-700">{t('field.title')}</span>
              <Input
                placeholder={t('placeholder.title')}
                invalid={!!errors.title}
                {...register('title')}
              />
              {errors.title ? (
                <span className="text-xs text-danger">{errors.title.message}</span>
              ) : null}
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-2 text-neutral-700">
                {t('field.description')}
                <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                  {t('optionalBadge')}
                </span>
              </span>
              <textarea
                rows={6}
                placeholder={t('placeholder.description')}
                aria-invalid={errors.description ? true : undefined}
                className={cn(textareaClass, fieldBorder(!!errors.description))}
                {...register('description')}
              />
              {errors.description ? (
                <span className="text-xs text-danger">{errors.description.message}</span>
              ) : null}
            </label>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              Учет автомобиля
            </h2>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-700">Тип учета</span>
              <select
                className={cn(selectClass, fieldBorder(!!errors.vehicleAccounting))}
                aria-invalid={errors.vehicleAccounting ? true : undefined}
                {...register('vehicleAccounting')}
              >
                <option value="RU">Российский учет</option>
                <option value="KG_GTD">Кыргызский учет — ГТД</option>
                <option value="KG_TPO">Кыргызский учет — ТПО (переоформление через год)</option>
                <option value="KG_QUOTA">Кыргызский учет — квота (только электромобили)</option>
              </select>
              {vehicleAccounting === 'KG_QUOTA' ? (
                <span className="text-xs text-neutral-500">
                  Квотные электромобили остаются на кыргызском учете и не растамаживаются на российский учет.
                </span>
              ) : null}
              {errors.vehicleAccounting ? (
                <span className="text-xs text-danger">{errors.vehicleAccounting.message}</span>
              ) : null}
            </label>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.vehicle')}
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-neutral-700">{t('field.brandId')}</span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.brandId))}
                  aria-invalid={errors.brandId ? true : undefined}
                  {...register('brandId')}
                  defaultValue=""
                >
                  <option value="">
                    {t('placeholder.select')}
                  </option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                {errors.brandId ? (
                  <span className="text-xs text-danger">{errors.brandId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="text-neutral-700">{t('field.modelId')}</span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.modelId))}
                  aria-invalid={errors.modelId ? true : undefined}
                  disabled={!brandId}
                  {...register('modelId')}
                  defaultValue=""
                >
                  <option value="">
                    {brandId ? t('placeholder.select') : t('placeholder.selectBrandFirst')}
                  </option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                {errors.modelId ? (
                  <span className="text-xs text-danger">{errors.modelId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.year')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <Input
                  type="number"
                  inputMode="numeric"
                  placeholder={t('placeholder.year')}
                  invalid={!!errors.year}
                  {...register('year', { setValueAs: (v) => (v === '' || v == null ? null : Number(v)) })}
                />
                {errors.year ? (
                  <span className="text-xs text-danger">{errors.year.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.mileage')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <Input
                  type="number"
                  inputMode="numeric"
                  placeholder={t('placeholder.mileage')}
                  invalid={!!errors.mileage}
                  {...register('mileage', { setValueAs: (v) => (v === '' || v == null ? null : Number(v)) })}
                />
                {errors.mileage ? (
                  <span className="text-xs text-danger">{errors.mileage.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.bodyType')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.bodyType))}
                  aria-invalid={errors.bodyType ? true : undefined}
                  {...register('bodyType')}
                  defaultValue=""
                >
                  <option value="">
                    {t('placeholder.select')}
                  </option>
                  {BODY_TYPES.map((v) => (
                    <option key={v} value={v}>
                      {tBody(v)}
                    </option>
                  ))}
                </select>
                {errors.bodyType ? (
                  <span className="text-xs text-danger">{errors.bodyType.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.fuelType')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.fuelType))}
                  aria-invalid={errors.fuelType ? true : undefined}
                  {...register('fuelType')}
                  defaultValue=""
                >
                  <option value="">
                    {t('placeholder.select')}
                  </option>
                  {FUEL_TYPES.map((v) => (
                    <option key={v} value={v}>
                      {tFuel(v)}
                    </option>
                  ))}
                </select>
                {errors.fuelType ? (
                  <span className="text-xs text-danger">{errors.fuelType.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.transmission')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.transmission))}
                  aria-invalid={errors.transmission ? true : undefined}
                  {...register('transmission')}
                  defaultValue=""
                >
                  <option value="">
                    {t('placeholder.select')}
                  </option>
                  {TRANSMISSIONS.map((v) => (
                    <option key={v} value={v}>
                      {tTrans(v)}
                    </option>
                  ))}
                </select>
                {errors.transmission ? (
                  <span className="text-xs text-danger">{errors.transmission.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.drive')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.drive))}
                  aria-invalid={errors.drive ? true : undefined}
                  {...register('drive')}
                  defaultValue=""
                >
                  <option value="">
                    {t('placeholder.select')}
                  </option>
                  {DRIVES.map((v) => (
                    <option key={v} value={v}>
                      {tDrive(v)}
                    </option>
                  ))}
                </select>
                {errors.drive ? (
                  <span className="text-xs text-danger">{errors.drive.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.condition')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.condition))}
                  aria-invalid={errors.condition ? true : undefined}
                  {...register('condition')}
                  defaultValue=""
                >
                  <option value="">
                    {t('placeholder.select')}
                  </option>
                  {CONDITIONS.map((v) => (
                    <option key={v} value={v}>
                      {tCond(v)}
                    </option>
                  ))}
                </select>
                {errors.condition ? (
                  <span className="text-xs text-danger">{errors.condition.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.color')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <Input
                  placeholder={t('placeholder.color')}
                  invalid={!!errors.color}
                  {...register('color')}
                />
                {errors.color ? (
                  <span className="text-xs text-danger">{errors.color.message}</span>
                ) : null}
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.price')}
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_140px]">
              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2 text-neutral-700">
                  {t('field.price')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <Input
                  inputMode="decimal"
                  placeholder={t('placeholder.price')}
                  invalid={!!errors.price}
                  {...register('price')}
                />
                {errors.price ? (
                  <span className="text-xs text-danger">{errors.price.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="text-neutral-700">{t('field.currency')}</span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.currency))}
                  aria-invalid={errors.currency ? true : undefined}
                  {...register('currency')}
                >
                  {CURRENCIES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.location')}
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-neutral-700">{t('field.regionId')}</span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.regionId))}
                  aria-invalid={errors.regionId ? true : undefined}
                  {...register('regionId')}
                  value={regionId ?? ''}
                  onChange={(e) => {
                    setValue('regionId', e.target.value, { shouldValidate: true });
                    setValue('cityId', '' as never, { shouldValidate: false });
                  }}
                >
                  <option value="" disabled>
                    {t('placeholder.select')}
                  </option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {errors.regionId ? (
                  <span className="text-xs text-danger">{errors.regionId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="text-neutral-700">{t('field.cityId')}</span>
                <input type="hidden" {...register('cityId')} />
                <CityCombobox
                  regionId={regionId ?? undefined}
                  value={cityId ?? undefined}
                  onChange={(id) =>
                    setValue('cityId', id, { shouldValidate: true, shouldDirty: true })
                  }
                  invalid={!!errors.cityId}
                />
                {errors.cityId ? (
                  <span className="text-xs text-danger">{errors.cityId.message}</span>
                ) : null}
              </label>
            </div>
          </section>

          <p className="rounded-md bg-neutral-50 p-3 text-sm text-neutral-600">
            {t('photosNote')}
          </p>

          {serverError ? (
            <p role="alert" className="rounded-sm bg-danger/10 p-2 text-sm text-danger">
              {serverError}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-4">
            <Link href="/me" className="text-sm text-neutral-600 hover:underline">
              {tc('back')}
            </Link>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? tc('submitting') : t('submit')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
