'use client';

// [track-W13] Многошаговая форма подачи объявления о запчасти/шинах. Подача
// kind=PART|WHEEL диспетчеризуется в апи через POST /v1/listings (см. W12).
// Валидация: partListingCreateSchema + wheelTireSchema из @avto05/validators.
import type { BrandDto, CategoryNodeDto, RegionDto } from '@avto05/types';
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
import { normalizePartNumber, partListingCreateSchema, wheelTireSchema } from '@avto05/validators';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import { CityCombobox } from './CityCombobox';
import { PhotoUploader } from './PhotoUploader';

import {
  AttributesForm,
  CompatibilityPicker,
  PartsCategoryPicker,
  type CompatibilityEntry,
  type PartAttributesValue,
} from '@/components/parts';
import { catalogApi } from '@/lib/api/catalog';
import { ApiError } from '@/lib/api/client';
import { listingsApi } from '@/lib/api/listings';
import { extractPartsRoot, partsApi } from '@/lib/api/parts';
import { getAccessToken } from '@/lib/api/token-store';
import { readCityCookie } from '@/lib/city';

const DEFAULT_REGION_ISO = 'RU-DA';

const CURRENCIES = ['RUB', 'USD', 'EUR'] as const;

type Kind = 'PART' | 'WHEEL';

interface FormState {
  kind: Kind;
  partCategorySlug: string;
  compatibility: CompatibilityEntry[];
  attributes: PartAttributesValue;
  title: string;
  description: string;
  price: string;
  currency: 'RUB' | 'USD' | 'EUR';
  regionId: string;
  cityId: string;
  // [contract-change 2026-12-03] Телефон необязателен — как и в объявлениях авто.
  contactPhone: string;
}

const EMPTY_ATTRS: PartAttributesValue = {
  partCondition: '',
  partOriginality: '',
  partNumber: '',
  partBrand: '',
  wheel: undefined,
};

export interface CreatePartListingFormProps {
  initialKind: Kind;
  onCancel?: () => void;
}

export function CreatePartListingForm({ initialKind, onCancel }: CreatePartListingFormProps) {
  const t = useTranslations('parts.form');
  const tListing = useTranslations('listing.create');
  const tPhotos = useTranslations('listing.create.photos');
  const tCommon = useTranslations('auth.common');
  const router = useRouter();

  const [authChecked, setAuthChecked] = useState(false);
  const [step, setStep] = useState(1);
  const [partsRoot, setPartsRoot] = useState<CategoryNodeDto | null>(null);
  const [partsLoading, setPartsLoading] = useState(true);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [regions, setRegions] = useState<RegionDto[]>([]);

  const [state, setState] = useState<FormState>({
    kind: initialKind,
    partCategorySlug: '',
    compatibility: [],
    attributes: { ...EMPTY_ATTRS, wheel: initialKind === 'WHEEL' ? {} : undefined },
    title: '',
    description: '',
    price: '',
    currency: 'RUB',
    regionId: '',
    cityId: '',
    contactPhone: '',
  });

  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = getAccessToken();
    if (!token) {
      router.replace(
        `/login?next=${encodeURIComponent(`/listing/new?kind=${initialKind.toLowerCase()}`)}`,
      );
      return;
    }
    setAuthChecked(true);
  }, [router, initialKind]);

  useEffect(() => {
    if (!authChecked) return;
    let cancelled = false;
    Promise.all([
      partsApi.categoryTree(),
      catalogApi.brands(readCityCookie().regionIso),
      catalogApi.regions(),
    ])
      .then(([tree, brs, regs]) => {
        if (cancelled) return;
        setPartsRoot(extractPartsRoot(tree.items));
        setPartsLoading(false);
        setBrands(brs.items);
        setRegions(regs.items);
        const def = regs.items.find((r) => r.iso === DEFAULT_REGION_ISO);
        if (def) {
          setState((s) => ({ ...s, regionId: def.id }));
        }
      })
      .catch(() => {
        if (cancelled) return;
        setPartsLoading(false);
        setServerError(tCommon('errorGeneric'));
      });
    return () => {
      cancelled = true;
    };
  }, [authChecked, tCommon]);

  const isWheelCategory = useMemo(
    () => state.partCategorySlug.startsWith('parts/wheels-tires'),
    [state.partCategorySlug],
  );

  // Если выбрали категорию шин/дисков, автоматически переключаем kind=WHEEL.
  useEffect(() => {
    if (isWheelCategory && state.kind !== 'WHEEL') {
      setState((s) => ({
        ...s,
        kind: 'WHEEL',
        attributes: { ...s.attributes, wheel: s.attributes.wheel ?? {} },
      }));
    }
  }, [isWheelCategory, state.kind]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]): void {
    setState((s) => ({ ...s, [key]: value }));
  }

  function validateStep(current: number): boolean {
    const errors: Record<string, string> = {};
    if (current === 1) {
      if (!state.partCategorySlug) errors.partCategorySlug = t('category.selectFirst');
    }
    if (current === 2) {
      if (state.kind === 'PART' && state.compatibility.length === 0) {
        errors.compatibility = t('compatibility.required');
      }
      for (const [i, c] of state.compatibility.entries()) {
        if (!c.brandId) errors[`compatibility.${i}.brandId`] = t('compatibility.brand');
        if (c.yearFrom != null && c.yearTo != null && c.yearFrom > c.yearTo) {
          errors[`compatibility.${i}.yearFrom`] = 'yearFrom > yearTo';
        }
      }
    }
    if (current === 3) {
      if (!state.attributes.partCondition) errors.partCondition = t('condition.label');
      if (state.attributes.partNumber) {
        const norm = normalizePartNumber(state.attributes.partNumber);
        if (!/^[A-Z0-9]{1,40}$/.test(norm)) errors.partNumber = t('partNumber.invalid');
      }
      if (state.kind === 'WHEEL') {
        const w = state.attributes.wheel ?? {};
        const parsed = wheelTireSchema.safeParse(w);
        if (!parsed.success) {
          for (const issue of parsed.error.issues) {
            errors[`wheel.${issue.path.join('.')}`] = issue.message;
          }
        }
      }
    }
    if (current === 4) {
      if (state.title.trim().length < 1) errors.title = tListing('field.title');
      if (state.description.trim().length < 20) errors.description = tListing('field.description');
      if (!state.price || Number(state.price) <= 0) errors.price = tListing('field.price');
      if (!state.regionId) errors.regionId = tListing('field.regionId');
      if (!state.cityId) errors.cityId = tListing('field.cityId');
      if (photos.length === 0) errors.photos = tPhotos('required');
    }
    setStepErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function findCategoryIdBySlug(slug: string): Promise<string | null> {
    // CategoryNode не возвращает id… но возвращает! CategoryDto extended.
    if (!partsRoot) return null;
    const stack: CategoryNodeDto[] = [...partsRoot.children];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (node.slug === slug) return node.id;
      for (const c of node.children) stack.push(c);
    }
    return null;
  }

  async function handleSubmit(): Promise<void> {
    setServerError(null);
    if (!validateStep(4)) return;

    const categoryId = await findCategoryIdBySlug(state.partCategorySlug);
    if (!categoryId) {
      setServerError('category not found');
      return;
    }

    const attrs = state.attributes;
    const baseAttributes: Record<string, unknown> = {
      condition: attrs.partCondition,
    };
    if (attrs.partOriginality) baseAttributes.originality = attrs.partOriginality;
    if (attrs.partNumber) baseAttributes.partNumber = normalizePartNumber(attrs.partNumber);
    if (attrs.partBrand) baseAttributes.partBrand = attrs.partBrand;
    if (state.kind === 'WHEEL' && attrs.wheel) {
      Object.assign(baseAttributes, attrs.wheel);
    }

    const payload: Record<string, unknown> = {
      kind: state.kind,
      categoryId,
      partCategorySlug: state.partCategorySlug,
      title: state.title.trim(),
      description: state.description.trim(),
      price: state.price,
      currency: state.currency,
      regionId: state.regionId,
      cityId: state.cityId,
      partCondition: attrs.partCondition,
      compatibleVehicles: state.compatibility.map((c) => ({
        brandId: c.brandId,
        modelId: c.modelId,
        generationId: c.generationId,
        yearFrom: c.yearFrom,
        yearTo: c.yearTo,
      })),
      attributes: baseAttributes,
      brandId: null,
      modelId: null,
      year: null,
      mileage: null,
      bodyType: null,
      fuelType: null,
      transmission: null,
      drive: null,
      color: null,
      condition: null,
    };
    if (attrs.partOriginality) payload.partOriginality = attrs.partOriginality;
    if (attrs.partNumber) payload.partNumber = normalizePartNumber(attrs.partNumber);
    if (attrs.partBrand) payload.partBrand = attrs.partBrand;
    // [contract-change 2026-12-03] Пустой телефон = только чат.
    if (state.contactPhone.trim()) payload.contactPhone = state.contactPhone.trim();

    const parsed = partListingCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        errs[issue.path.join('.')] = issue.message;
      }
      setStepErrors(errs);
      setServerError(parsed.error.issues[0]?.message ?? 'validation failed');
      return;
    }

    setSubmitting(true);
    setPhotoError(null);
    try {
      // payload совместим с базовым CreateListingRequest (с ослабленной типизацией).
      const created = await listingsApi.create(payload as never);
      for (const file of photos) {
        await listingsApi.uploadPhoto(created.id, file);
      }
      // [contract-change 2026-12-03] Телефон при публикации не требуется —
      // объявление уходит на публикацию (или премодерацию) сразу.
      await listingsApi.submit(created.id);
      router.push('/me/listings?published=' + encodeURIComponent(created.shortId));
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.problem.detail ?? err.problem.title);
      } else {
        setServerError(tListing('errors.savedDraft'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!authChecked) {
    return (
      <Card className="shadow-md">
        <CardContent>
          <p className="py-6 text-sm text-neutral-600">{tListing('loading')}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle>{tListing('title')}</CardTitle>
        <CardDescription>{t('stepNum', { current: step, total: 4 })}</CardDescription>
        <Steps current={step} />
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-6">
          {step === 1 ? (
            <section className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-neutral-900">{t('category.title')}</h2>
              <PartsCategoryPicker
                partsRoot={partsRoot}
                loading={partsLoading}
                value={state.partCategorySlug}
                onChange={(slug) => update('partCategorySlug', slug)}
                invalid={!!stepErrors.partCategorySlug}
              />
              {stepErrors.partCategorySlug ? (
                <span className="text-xs text-danger">{stepErrors.partCategorySlug}</span>
              ) : null}
            </section>
          ) : null}

          {step === 2 ? (
            <section className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-neutral-900">
                {t('steps.compatibility')}
              </h2>
              <CompatibilityPicker
                brands={brands}
                value={state.compatibility}
                onChange={(next) => update('compatibility', next)}
                invalid={!!stepErrors.compatibility}
                required={state.kind === 'PART'}
              />
            </section>
          ) : null}

          {step === 3 ? (
            <section className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-neutral-900">{t('steps.attributes')}</h2>
              <AttributesForm
                kind={state.kind}
                value={state.attributes}
                onChange={(next) => update('attributes', next)}
                errors={stepErrors as never}
              />
            </section>
          ) : null}

          {step === 4 ? (
            <section className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-neutral-900">{t('steps.details')}</h2>
              <DetailsStep state={state} regions={regions} onChange={update} errors={stepErrors} />
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-neutral-900">
                  {tListing('section.photos')}
                </h3>
                <PhotoUploader
                  files={photos}
                  onChange={setPhotos}
                  error={photoError ?? stepErrors.photos}
                  max={10}
                />
              </div>
              <p className="rounded-md bg-neutral-50 p-3 text-sm text-neutral-600">
                {tListing('promotionHint')}{' '}
                <Link
                  href="/me/bonuses"
                  className="font-medium text-theme-blue-700 hover:underline"
                >
                  {tListing('promotion.all')}
                </Link>
              </p>
            </section>
          ) : null}

          {serverError ? (
            <p role="alert" className="rounded-sm bg-danger/10 p-2 text-sm text-danger">
              {serverError}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            {step === 1 ? (
              onCancel ? (
                <button
                  type="button"
                  onClick={onCancel}
                  className="text-sm text-neutral-600 hover:underline"
                >
                  {tCommon('back')}
                </button>
              ) : (
                <Link href="/me" className="text-sm text-neutral-600 hover:underline">
                  {tCommon('back')}
                </Link>
              )
            ) : (
              <Button type="button" variant="secondary" size="md" onClick={() => setStep(step - 1)}>
                {t('back')}
              </Button>
            )}
            {step < 4 ? (
              <Button
                type="button"
                onClick={() => {
                  if (validateStep(step)) setStep(step + 1);
                }}
                data-testid={`step-next-${step}`}
              >
                {t('next')}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                data-testid="parts-submit"
              >
                {submitting ? t('submitting') : t('submit')}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Steps({ current }: { current: number }) {
  const t = useTranslations('parts.form.steps');
  const labels: Array<{ index: number; label: string }> = [
    { index: 1, label: t('category') },
    { index: 2, label: t('compatibility') },
    { index: 3, label: t('attributes') },
    { index: 4, label: t('details') },
  ];
  return (
    <ol className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      {labels.map(({ index, label }) => (
        <li
          key={index}
          className={cn(
            'flex items-center gap-1 rounded-full px-2.5 py-1',
            index === current
              ? 'bg-brand-red-500/10 text-brand-red-600'
              : index < current
                ? 'bg-success-50 text-success-700'
                : 'bg-neutral-100 text-neutral-500',
          )}
        >
          <span className="font-semibold">{index}</span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function DetailsStep({
  state,
  regions,
  onChange,
  errors,
}: {
  state: FormState;
  regions: RegionDto[];
  onChange: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  errors: Record<string, string>;
}) {
  const t = useTranslations('listing.create');
  const selectClass =
    'flex h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-base text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2';

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <label className="md:col-span-2 flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('field.title')}</span>
        <Input
          value={state.title}
          onChange={(e) => onChange('title', e.target.value)}
          placeholder={t('placeholder.title')}
          invalid={!!errors.title}
        />
      </label>
      <label className="md:col-span-2 flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('field.description')}</span>
        <textarea
          rows={6}
          value={state.description}
          onChange={(e) => onChange('description', e.target.value)}
          placeholder={t('placeholder.description')}
          className={cn(
            'flex min-h-[140px] w-full rounded-md border bg-white px-3 py-2 text-base text-neutral-900',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
            errors.description ? 'border-danger' : 'border-neutral-200',
          )}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('field.price')}</span>
        <Input
          inputMode="decimal"
          value={state.price}
          onChange={(e) => onChange('price', e.target.value)}
          placeholder={t('placeholder.price')}
          invalid={!!errors.price}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('field.currency')}</span>
        <select
          className={selectClass}
          value={state.currency}
          onChange={(e) => onChange('currency', e.target.value as FormState['currency'])}
        >
          {CURRENCIES.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('field.regionId')}</span>
        <select
          className={selectClass}
          value={state.regionId}
          onChange={(e) => {
            onChange('regionId', e.target.value);
            onChange('cityId', '');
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
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('field.cityId')}</span>
        <CityCombobox
          regionId={state.regionId || undefined}
          value={state.cityId || undefined}
          onChange={(id) => onChange('cityId', id)}
          invalid={!!errors.cityId}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm md:col-span-2">
        <span className="flex items-center gap-1 text-neutral-700">
          {t('field.contactPhone')}
          <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
            {t('optionalBadge')}
          </span>
        </span>
        <Input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          value={state.contactPhone}
          onChange={(e) => onChange('contactPhone', e.target.value)}
          placeholder={t('placeholder.contactPhone')}
        />
        <span className="text-xs text-neutral-500">{t('contacts.hint')}</span>
      </label>
    </div>
  );
}
