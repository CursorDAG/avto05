'use client';

import type {
  BrandDto,
  CategoryDto,
  GenerationDto,
  ListingDto,
  ListingPhotoDto,
  ModelDto,
  RegionDto,
  TrimDto,
} from '@avto05/types';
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
import {
  BodyType,
  Condition,
  CreateListingRequest,
  DriveType,
  FuelType,
  Transmission,
} from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Flame, Star } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, type DefaultValues } from 'react-hook-form';
import { z } from 'zod';

import { CityCombobox } from './CityCombobox';
import { ListingMap } from './ListingMap';
import { MapPointPicker } from './MapPointPicker';
import { PhotoUploader } from './PhotoUploader';

import { authApi } from '@/lib/api/auth';
import { catalogApi } from '@/lib/api/catalog';
import { apiFetch, ApiError } from '@/lib/api/client';
import { listingsApi, type CreateListingBody, type UpdateListingBody } from '@/lib/api/listings';
import { partsApi } from '@/lib/api/parts';
import { getAccessToken } from '@/lib/api/token-store';
import { readCityCookie } from '@/lib/city';
import { mapApiErrorToI18n } from '@/lib/error-i18n';
import { savePromoApplyResult, type PromoCreditType } from '@/lib/promo-result';

const CURRENT_YEAR = new Date().getFullYear() + 1;

const VehicleFormSchema = CreateListingRequest.omit({ categoryId: true }).extend({
  title: z.string().trim().min(8, 'Заголовок — минимум 8 символов').max(120),
  description: z.string().trim().min(20, 'Описание — минимум 20 символов').max(8000),
  price: z
    .string()
    .trim()
    .min(1, 'Укажите цену')
    .refine((value) => Number(value) > 0, 'Цена должна быть больше нуля'),
  brandId: z.string().min(1, 'Выберите марку'),
  modelId: z.string().min(1, 'Выберите модель'),
  year: z
    .number({ invalid_type_error: 'Укажите год выпуска', required_error: 'Укажите год выпуска' })
    .int()
    .min(1950, 'Год не раньше 1950')
    .max(CURRENT_YEAR, 'Год не позже следующего'),
  mileage: z
    .number({ invalid_type_error: 'Укажите пробег', required_error: 'Укажите пробег' })
    .int()
    .min(0, 'Пробег не может быть отрицательным')
    .max(2_000_000, 'Проверьте пробег'),
  vin: z
    .string()
    .trim()
    .max(17)
    .optional()
    .refine(
      (value) => !value || /^[A-HJ-NPR-Z0-9]{17}$/.test(value.toUpperCase()),
      'VIN — 17 символов без I, O и Q',
    ),
  generationId: z.string().optional(),
  trimId: z.string().optional(),
  engineVolume: z.preprocess(
    (value) =>
      value === '' || value === null || (typeof value === 'number' && Number.isNaN(value))
        ? undefined
        : value,
    z.number().min(0.1, 'Объём от 0,1 л').max(20, 'Объём до 20 л').optional(),
  ),
  enginePower: z.preprocess(
    (value) =>
      value === '' || value === null || (typeof value === 'number' && Number.isNaN(value))
        ? undefined
        : value,
    z.number().int().min(1, 'Мощность от 1 л.с.').max(2000, 'Проверьте мощность').optional(),
  ),
  bodyType: z.string().min(1, 'Выберите тип кузова').pipe(BodyType),
  fuelType: z.string().min(1, 'Выберите тип топлива').pipe(FuelType),
  transmission: z.string().min(1, 'Выберите коробку передач').pipe(Transmission),
  drive: z.string().min(1, 'Выберите привод').pipe(DriveType),
  condition: z.string().min(1, 'Выберите состояние').pipe(Condition),
  color: z.string().trim().min(2, 'Укажите цвет').max(32),
  regionId: z.string().min(1, 'Выберите регион'),
  cityId: z.string().min(1, 'Выберите город'),
  address: z.string().trim().max(200, 'Адрес — не больше 200 символов').optional(),
});

type VehicleFormValues = z.infer<typeof VehicleFormSchema>;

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

const FIELD_PATH_MAP: Record<string, keyof VehicleFormValues> = {
  title: 'title',
  description: 'description',
  price: 'price',
  brandId: 'brandId',
  modelId: 'modelId',
  generationId: 'generationId',
  trimId: 'trimId',
  engineVolume: 'engineVolume',
  enginePower: 'enginePower',
  regionId: 'regionId',
  cityId: 'cityId',
  address: 'address',
  year: 'year',
  mileage: 'mileage',
  bodyType: 'bodyType',
  fuelType: 'fuelType',
  transmission: 'transmission',
  drive: 'drive',
  condition: 'condition',
  color: 'color',
  vin: 'vin',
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

const inputErrorClass = 'border-danger';

function fieldBorder(invalid: boolean | undefined): string {
  return invalid ? inputErrorClass : 'border-neutral-200';
}

function RequiredMark() {
  return (
    <span className="text-danger" aria-hidden>
      *
    </span>
  );
}

interface CreditsResponse {
  balances: { TOP: number; URGENT: number };
}

type VinStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'decoded'; brand: string; year: number | null }
  | { state: 'recognized'; brand: string; year: number | null }
  | { state: 'notFound' }
  | { state: 'error' };

export interface CreateListingFormProps {
  initialListing?: ListingDto;
  /** Публичный ключ Yandex JavaScript API: включает выбор точки на карте. */
  mapsKey?: string;
}

export function CreateListingForm({ initialListing, mapsKey = '' }: CreateListingFormProps = {}) {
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
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [emailNotVerified, setEmailNotVerified] = useState(false);
  const [emailResent, setEmailResent] = useState(false);
  const [phoneNotVerified, setPhoneNotVerified] = useState(false);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [models, setModels] = useState<ModelDto[]>([]);
  const [generations, setGenerations] = useState<GenerationDto[]>([]);
  const [trims, setTrims] = useState<TrimDto[]>([]);
  const [regions, setRegions] = useState<RegionDto[]>([]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<ListingPhotoDto[]>(
    initialListing?.photos ?? [],
  );
  const [credits, setCredits] = useState<CreditsResponse | null>(null);
  const [promoTop, setPromoTop] = useState(false);
  const [promoUrgent, setPromoUrgent] = useState(false);
  const [vinStatus, setVinStatus] = useState<VinStatus>({ state: 'idle' });
  const [cityLabel, setCityLabel] = useState<string>(initialListing?.cityName ?? '');
  const [mapAddress, setMapAddress] = useState<string>(initialListing?.address ?? '');
  const [mapCenter, setMapCenter] = useState<[number, number] | null>(null);

  const defaultValues = useMemo<DefaultValues<VehicleFormValues>>(
    () => ({
      title: initialListing?.title ?? '',
      description: initialListing?.description ?? '',
      price: initialListing?.price ?? '',
      currency: initialListing?.currency ?? 'RUB',
      isNegotiable: initialListing?.isNegotiable ?? false,
      isExchange: initialListing?.isExchange ?? false,
      brandId: initialListing?.brandId ?? '',
      modelId: initialListing?.modelId ?? '',
      generationId: initialListing?.generationId ?? '',
      trimId: initialListing?.trimId ?? '',
      engineVolume: initialListing?.engineVolume ?? undefined,
      enginePower: initialListing?.enginePower ?? undefined,
      year: initialListing?.year ?? undefined,
      mileage: initialListing?.mileage ?? undefined,
      vin: initialListing?.vin ?? '',
      bodyType: initialListing?.bodyType ?? undefined,
      fuelType: initialListing?.fuelType ?? undefined,
      transmission: initialListing?.transmission ?? undefined,
      drive: initialListing?.drive ?? undefined,
      color: initialListing?.color ?? '',
      condition: initialListing?.condition ?? 'USED',
      regionId: initialListing?.regionId ?? '',
      cityId: initialListing?.cityId ?? '',
      address: initialListing?.address ?? '',
      lat: initialListing?.lat ?? undefined,
      lng: initialListing?.lng ?? undefined,
      vehicleAccounting: initialListing?.vehicleAccounting ?? 'RU',
      customsCleared: initialListing?.customsCleared ?? true,
      attributes: initialListing?.attributes ?? {},
    }),
    [initialListing],
  );

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VehicleFormValues>({
    resolver: zodResolver(VehicleFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = getAccessToken();
    if (!token) {
      const next = initialListing ? `/listing/${initialListing.shortId}/edit` : '/listing/new';
      router.replace(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    setAuthChecked(true);
  }, [initialListing, router]);

  useEffect(() => {
    if (!authChecked) return;
    let cancelled = false;
    Promise.all([
      catalogApi.categories(),
      catalogApi.brands(readCityCookie().regionIso),
      catalogApi.regions(),
      apiFetch<CreditsResponse>('/billing/credits').catch(() => null),
    ])
      .then(([cats, brs, regs, creditBalances]) => {
        if (cancelled) return;
        setCategories(cats.items);
        setBrands(brs.items);
        setRegions(regs.items);
        setCredits(creditBalances);
        if (!initialListing?.regionId) {
          const def = regs.items.find((r) => r.iso === DEFAULT_REGION_ISO);
          if (def) {
            setValue('regionId', def.id, { shouldDirty: false, shouldValidate: false });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setServerError(tc('errorGeneric'));
      });
    return () => {
      cancelled = true;
    };
  }, [authChecked, initialListing?.regionId, setValue, tc]);

  const brandId = watch('brandId');
  const modelId = watch('modelId');
  const generationId = watch('generationId');
  const trimId = watch('trimId');
  const regionId = watch('regionId');
  const cityId = watch('cityId');
  const lat = watch('lat');
  const lng = watch('lng');
  const vin = (watch('vin') ?? '').toUpperCase();
  const vehicleAccounting = watch('vehicleAccounting');
  const addressValue = watch('address') ?? '';

  // Не пересобираем iframe на каждый символ: адрес применяется после паузы.
  useEffect(() => {
    const timer = window.setTimeout(() => setMapAddress(addressValue), 700);
    return () => window.clearTimeout(timer);
  }, [addressValue]);

  const regionName =
    regions.find((region) => region.id === regionId)?.name ?? initialListing?.regionName ?? '';
  const previewCityName = cityLabel || initialListing?.cityName || '';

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
    return () => {
      cancelled = true;
    };
  }, [brandId]);

  useEffect(() => {
    if (!modelId) {
      setGenerations([]);
      return;
    }
    let cancelled = false;
    catalogApi
      .generations(modelId)
      .then((res) => {
        if (!cancelled) setGenerations(res.items);
      })
      .catch(() => {
        if (!cancelled) setGenerations([]);
      });
    return () => {
      cancelled = true;
    };
  }, [modelId]);

  useEffect(() => {
    if (!modelId) {
      setTrims([]);
      return;
    }
    let cancelled = false;
    catalogApi
      .trims(modelId)
      .then((res) => {
        if (!cancelled) setTrims(res.items);
      })
      .catch(() => {
        if (!cancelled) setTrims([]);
      });
    return () => {
      cancelled = true;
    };
  }, [modelId]);

  const visibleTrims = useMemo(
    () => (generationId ? trims.filter((trim) => trim.generationId === generationId) : trims),
    [generationId, trims],
  );

  const lastDecodedVin = useRef('');
  useEffect(() => {
    if (brands.length === 0) return;
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || lastDecodedVin.current === vin) {
      if (vin.length < 17) setVinStatus({ state: 'idle' });
      return;
    }
    lastDecodedVin.current = vin;
    setVinStatus({ state: 'checking' });
    const timer = window.setTimeout(() => {
      partsApi
        .vehicleByVin(vin)
        .then((res) => {
          if (!res) {
            setVinStatus({ state: 'notFound' });
            return;
          }
          const brand = brands.find((item) => item.id === res.brandId);
          if (!brand) {
            setVinStatus({ state: 'notFound' });
            return;
          }
          // Не перетираем то, что пользователь уже выбрал вручную: VIN-декод
          // приходит асинхронно и раньше затирал марку/модель.
          if (!getValues('brandId')) {
            setValue('brandId', res.brandId, { shouldValidate: true, shouldDirty: true });
          }
          if (!getValues('modelId') && res.modelId) {
            setValue('modelId', res.modelId, { shouldValidate: true, shouldDirty: true });
          }
          if (!getValues('year') && res.year) {
            setValue('year', res.year, { shouldValidate: true, shouldDirty: true });
          }
          setVinStatus({
            state: 'recognized',
            brand: brand.name,
            year: res.year,
          });
        })
        .catch(() => setVinStatus({ state: 'error' }));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [brands, getValues, setValue, vin]);

  const categoryIds = useMemo(() => {
    const bySlug = new Map(categories.map((category) => [category.slug, category.id]));
    return {
      new: bySlug.get('cars-new'),
      used: bySlug.get('cars-used'),
    };
  }, [categories]);

  async function removeExistingPhoto(photoId: string): Promise<void> {
    if (!initialListing) return;
    setPhotoError(null);
    try {
      await listingsApi.deletePhoto(initialListing.id, photoId);
      setExistingPhotos((current) => current.filter((photo) => photo.id !== photoId));
    } catch {
      setPhotoError(t('photos.removeError'));
    }
  }

  async function onSubmit(values: VehicleFormValues): Promise<void> {
    setServerError(null);
    setPhotoError(null);

    const categoryId = values.condition === 'NEW' ? categoryIds.new : categoryIds.used;
    if (!categoryId) {
      setServerError(t('categoryUnavailable'));
      return;
    }
    if (photos.length === 0 && existingPhotos.length === 0) {
      setPhotoError(t('photos.required'));
      return;
    }

    const payload = {
      ...values,
      categoryId,
      generationId: values.generationId || undefined,
      trimId: values.trimId || undefined,
      vin: values.vin?.trim().toUpperCase() || undefined,
      // Пустой Input не должен сохраняться как адрес-пустышка.
      address: values.address?.trim() || undefined,
      attributes: values.attributes ?? {},
    };

    let savedId: string | null = null;
    try {
      const saved = initialListing
        ? await listingsApi.update(initialListing.id, payload as UpdateListingBody)
        : await listingsApi.create(payload as CreateListingBody);
      savedId = saved.id;

      for (const file of photos) {
        await listingsApi.uploadPhoto(saved.id, file);
      }

      const requestedPromotions: PromoCreditType[] = [];
      if (promoUrgent) requestedPromotions.push('URGENT');
      if (promoTop) requestedPromotions.push('TOP');

      const needsSubmit =
        !initialListing || ['DRAFT', 'NEEDS_EDIT'].includes(initialListing.status);
      let finalStatus: string = saved.status;
      if (needsSubmit) {
        const submitted = await listingsApi.submit(saved.id);
        finalStatus = submitted.status;
        if (submitted.requiresPhoneVerification) {
          // Кредиты не списываем: объявление ещё не опубликовано. Итог покажем
          // на /me/listings после подтверждения телефона.
          if (requestedPromotions.length > 0) {
            savePromoApplyResult({
              shortId: saved.shortId,
              skipped: true,
              requested: requestedPromotions,
              applied: [],
              failed: [],
            });
          }
          router.push(`/verify-phone?next=${encodeURIComponent('/me/listings')}`);
          return;
        }
      }

      if (requestedPromotions.length > 0) {
        if (finalStatus !== 'PUBLISHED') {
          // Премодерация: продвигать ещё нечего — кредиты не списываем и явно
          // сообщаем об этом баннером на /me/listings.
          savePromoApplyResult({
            shortId: saved.shortId,
            skipped: true,
            requested: requestedPromotions,
            applied: [],
            failed: [],
          });
        } else {
          // Бонусы независимы: применяем каждый. Ошибки не глотаем — собираем
          // итог (что списано, что нет), чтобы показать его на /me/listings.
          const applied: PromoCreditType[] = [];
          const failed: PromoCreditType[] = [];
          for (const type of requestedPromotions) {
            try {
              await listingsApi.applyCredit(saved.id, type);
              applied.push(type);
            } catch {
              failed.push(type);
            }
          }
          savePromoApplyResult({
            shortId: saved.shortId,
            skipped: false,
            requested: requestedPromotions,
            applied,
            failed,
          });
        }
      }

      router.push('/me/listings?published=' + encodeURIComponent(saved.shortId));
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.problem.code === 'duplicate_vin') {
          setError('vin', {
            type: 'duplicate_vin',
            message: err.problem.detail ?? t('errors.duplicateVin'),
          });
          return;
        }
        if (err.status === 403 && err.problem.code === 'email_not_verified') {
          setEmailNotVerified(true);
          setServerError(err.problem.detail ?? t('errors.emailNotVerified'));
          return;
        }
        if (err.status === 403 && err.problem.code === 'phone_not_verified') {
          setPhoneNotVerified(true);
          setServerError(err.problem.detail ?? t('errors.phoneNotVerified'));
          return;
        }
        if (err.problem.errors && err.problem.errors.length > 0) {
          let hadField = false;
          for (const issue of err.problem.errors) {
            const key = FIELD_PATH_MAP[issue.path];
            if (key) {
              setError(key, { type: issue.code, message: issue.message });
              hadField = true;
            }
            if (issue.path === 'photos') {
              setPhotoError(issue.message);
              hadField = true;
            }
          }
          if (!hadField) setServerError(err.problem.detail ?? err.problem.title);
          return;
        }
        setServerError(err.problem.detail ?? err.problem.title);
        return;
      }
      if (savedId) {
        setServerError(t('errors.savedDraft'));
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
        <CardTitle>{initialListing ? t('editTitle') : t('title')}</CardTitle>
        <CardDescription>{t('subtitleRequired')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-8" onSubmit={handleSubmit(onSubmit)} noValidate>
          <p className="rounded-md border border-theme-blue-200 bg-theme-blue-50/60 p-3 text-sm text-neutral-700">
            {t('requiredHint')}
          </p>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.main')}
            </h2>

            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('field.title')} <RequiredMark />
              </span>
              <Input
                placeholder={t('placeholder.title')}
                maxLength={120}
                invalid={!!errors.title}
                {...register('title')}
              />
              {errors.title ? (
                <span className="text-xs text-danger">{errors.title.message}</span>
              ) : null}
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('field.description')} <RequiredMark />
              </span>
              <textarea
                rows={6}
                maxLength={8000}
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

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.vin')}
            </h2>
            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('field.vin')}
                <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                  {t('optionalBadge')}
                </span>
              </span>
              <Input
                value={vin}
                maxLength={17}
                autoComplete="off"
                spellCheck={false}
                placeholder={t('placeholder.vin')}
                invalid={!!errors.vin}
                onChange={(event) => {
                  lastDecodedVin.current = '';
                  setValue('vin', event.target.value.toUpperCase(), {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                }}
              />
              {errors.vin ? (
                <span className="text-xs text-danger">{errors.vin.message}</span>
              ) : null}
              <span className="text-xs text-neutral-500" role="status" aria-live="polite">
                {vinStatus.state === 'checking' ? t('vin.checking') : null}
                {vinStatus.state === 'decoded'
                  ? t('vin.decoded', {
                      brand: vinStatus.brand,
                      year: vinStatus.year ?? '—',
                    })
                  : null}
                {vinStatus.state === 'recognized'
                  ? t('vin.recognized', {
                      brand: vinStatus.brand,
                      year: vinStatus.year ?? '—',
                    })
                  : null}
                {vinStatus.state === 'notFound' ? t('vin.notFound') : null}
                {vinStatus.state === 'error' ? t('vin.error') : null}
                {vinStatus.state === 'idle' ? t('vin.hint') : null}
              </span>
            </label>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.vehicle')}
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.brandId')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.brandId))}
                  aria-invalid={errors.brandId ? true : undefined}
                  value={brandId ?? ''}
                  onChange={(event) => {
                    setValue('brandId', event.target.value, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('modelId', '', { shouldValidate: false, shouldDirty: true });
                    setValue('generationId', '', { shouldValidate: false, shouldDirty: true });
                    setValue('trimId', '', { shouldValidate: false, shouldDirty: true });
                  }}
                >
                  <option value="">{t('placeholder.select')}</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
                {errors.brandId ? (
                  <span className="text-xs text-danger">{errors.brandId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.modelId')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.modelId))}
                  aria-invalid={errors.modelId ? true : undefined}
                  disabled={!brandId}
                  {...register('modelId', {
                    onChange: () => {
                      setValue('generationId', '', {
                        shouldValidate: false,
                        shouldDirty: true,
                      });
                      setValue('trimId', '', {
                        shouldValidate: false,
                        shouldDirty: true,
                      });
                    },
                  })}
                >
                  <option value="">
                    {brandId ? t('placeholder.select') : t('placeholder.selectBrandFirst')}
                  </option>
                  {models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))}
                </select>
                {errors.modelId ? (
                  <span className="text-xs text-danger">{errors.modelId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.generationId')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.generationId))}
                  aria-invalid={errors.generationId ? true : undefined}
                  value={generationId ?? ''}
                  disabled={!modelId || generations.length === 0}
                  onChange={(event) => {
                    setValue('generationId', event.target.value, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('trimId', '', { shouldValidate: false, shouldDirty: true });
                  }}
                >
                  <option value="">
                    {!modelId
                      ? t('placeholder.selectModelFirst')
                      : generations.length === 0
                        ? t('placeholder.noGenerations')
                        : t('placeholder.anyGeneration')}
                  </option>
                  {generations.map((generation) => (
                    <option key={generation.id} value={generation.id}>
                      {generation.name} ({generation.yearStart}
                      {generation.yearEnd ? `–${generation.yearEnd}` : ' — н.в.'})
                    </option>
                  ))}
                </select>
                {errors.generationId ? (
                  <span className="text-xs text-danger">{errors.generationId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.trimId')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.trimId))}
                  aria-invalid={errors.trimId ? true : undefined}
                  value={trimId ?? ''}
                  disabled={!modelId || visibleTrims.length === 0}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setValue('trimId', nextId, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    const trim = visibleTrims.find((item) => item.id === nextId);
                    if (!trim) return;
                    setValue('engineVolume', trim.engineVolume ?? undefined, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('enginePower', trim.enginePower ?? undefined, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('fuelType', trim.fuelType, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('transmission', trim.transmission, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('drive', trim.drive, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                  }}
                >
                  <option value="">
                    {!modelId
                      ? t('placeholder.selectModelFirst')
                      : visibleTrims.length === 0
                        ? t('placeholder.noTrims')
                        : t('placeholder.anyTrim')}
                  </option>
                  {visibleTrims.map((trim) => (
                    <option key={trim.id} value={trim.id}>
                      {trim.name}
                    </option>
                  ))}
                </select>
                {errors.trimId ? (
                  <span className="text-xs text-danger">{errors.trimId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.year')} <RequiredMark />
                </span>
                <Input
                  type="number"
                  inputMode="numeric"
                  placeholder={t('placeholder.year')}
                  invalid={!!errors.year}
                  {...register('year', { valueAsNumber: true })}
                />
                {errors.year ? (
                  <span className="text-xs text-danger">{errors.year.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.mileage')} <RequiredMark />
                </span>
                <Input
                  type="number"
                  inputMode="numeric"
                  placeholder={t('placeholder.mileage')}
                  invalid={!!errors.mileage}
                  {...register('mileage', { valueAsNumber: true })}
                />
                {errors.mileage ? (
                  <span className="text-xs text-danger">{errors.mileage.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.engineVolume')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0.1"
                  max="20"
                  placeholder={t('placeholder.engineVolume')}
                  invalid={!!errors.engineVolume}
                  {...register('engineVolume', { valueAsNumber: true })}
                />
                {errors.engineVolume ? (
                  <span className="text-xs text-danger">{errors.engineVolume.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.enginePower')}
                  <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                    {t('optionalBadge')}
                  </span>
                </span>
                <Input
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  max="2000"
                  placeholder={t('placeholder.enginePower')}
                  invalid={!!errors.enginePower}
                  {...register('enginePower', { valueAsNumber: true })}
                />
                {errors.enginePower ? (
                  <span className="text-xs text-danger">{errors.enginePower.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.bodyType')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.bodyType))}
                  aria-invalid={errors.bodyType ? true : undefined}
                  {...register('bodyType')}
                >
                  <option value="">{t('placeholder.select')}</option>
                  {BODY_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {tBody(value)}
                    </option>
                  ))}
                </select>
                {errors.bodyType ? (
                  <span className="text-xs text-danger">{errors.bodyType.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.fuelType')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.fuelType))}
                  aria-invalid={errors.fuelType ? true : undefined}
                  {...register('fuelType')}
                >
                  <option value="">{t('placeholder.select')}</option>
                  {FUEL_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {tFuel(value)}
                    </option>
                  ))}
                </select>
                {errors.fuelType ? (
                  <span className="text-xs text-danger">{errors.fuelType.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.transmission')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.transmission))}
                  aria-invalid={errors.transmission ? true : undefined}
                  {...register('transmission')}
                >
                  <option value="">{t('placeholder.select')}</option>
                  {TRANSMISSIONS.map((value) => (
                    <option key={value} value={value}>
                      {tTrans(value)}
                    </option>
                  ))}
                </select>
                {errors.transmission ? (
                  <span className="text-xs text-danger">{errors.transmission.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.drive')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.drive))}
                  aria-invalid={errors.drive ? true : undefined}
                  {...register('drive')}
                >
                  <option value="">{t('placeholder.select')}</option>
                  {DRIVES.map((value) => (
                    <option key={value} value={value}>
                      {tDrive(value)}
                    </option>
                  ))}
                </select>
                {errors.drive ? (
                  <span className="text-xs text-danger">{errors.drive.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.condition')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.condition))}
                  aria-invalid={errors.condition ? true : undefined}
                  {...register('condition')}
                >
                  <option value="">{t('placeholder.select')}</option>
                  {CONDITIONS.map((value) => (
                    <option key={value} value={value}>
                      {tCond(value)}
                    </option>
                  ))}
                </select>
                {errors.condition ? (
                  <span className="text-xs text-danger">{errors.condition.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.color')} <RequiredMark />
                </span>
                <Input
                  placeholder={t('placeholder.color')}
                  maxLength={32}
                  invalid={!!errors.color}
                  {...register('color')}
                />
                {errors.color ? (
                  <span className="text-xs text-danger">{errors.color.message}</span>
                ) : null}
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.accounting')}
            </h2>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-700">{t('field.vehicleAccounting')}</span>
              <select
                className={cn(selectClass, fieldBorder(!!errors.vehicleAccounting))}
                aria-invalid={errors.vehicleAccounting ? true : undefined}
                {...register('vehicleAccounting')}
              >
                <option value="RU">{t('accounting.RU')}</option>
                <option value="KG_GTD">{t('accounting.KG_GTD')}</option>
                <option value="KG_TPO">{t('accounting.KG_TPO')}</option>
                <option value="KG_QUOTA">{t('accounting.KG_QUOTA')}</option>
              </select>
              {vehicleAccounting === 'KG_QUOTA' ? (
                <span className="text-xs text-neutral-500">{t('accounting.quotaHint')}</span>
              ) : null}
              {errors.vehicleAccounting ? (
                <span className="text-xs text-danger">{errors.vehicleAccounting.message}</span>
              ) : null}
            </label>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.price')}
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_140px]">
              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.price')} <RequiredMark />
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
                  {CURRENCIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.photos')}
            </h2>
            <PhotoUploader
              files={photos}
              onChange={setPhotos}
              existing={existingPhotos}
              onRemoveExisting={initialListing ? (id) => void removeExistingPhoto(id) : undefined}
              error={photoError ?? undefined}
              max={10}
            />
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.location')}
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.regionId')} <RequiredMark />
                </span>
                <select
                  className={cn(selectClass, fieldBorder(!!errors.regionId))}
                  aria-invalid={errors.regionId ? true : undefined}
                  {...register('regionId')}
                  value={regionId ?? ''}
                  onChange={(event) => {
                    setValue('regionId', event.target.value, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    setValue('cityId', '', { shouldValidate: false, shouldDirty: true });
                    setCityLabel('');
                  }}
                >
                  <option value="" disabled>
                    {t('placeholder.select')}
                  </option>
                  {regions.map((region) => (
                    <option key={region.id} value={region.id}>
                      {region.name}
                    </option>
                  ))}
                </select>
                {errors.regionId ? (
                  <span className="text-xs text-danger">{errors.regionId.message}</span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-1 text-neutral-700">
                  {t('field.cityId')} <RequiredMark />
                </span>
                <input type="hidden" {...register('cityId')} />
                <CityCombobox
                  regionId={regionId ?? undefined}
                  value={cityId ?? undefined}
                  initialLabel={initialListing?.cityName}
                  onChange={(id, city) => {
                    setValue('cityId', id, { shouldValidate: true, shouldDirty: true });
                    setCityLabel(city?.name ?? '');
                    setMapCenter(
                      typeof city?.lat === 'number' && typeof city.lng === 'number'
                        ? [city.lat, city.lng]
                        : null,
                    );
                  }}
                  invalid={!!errors.cityId}
                />
                {errors.cityId ? (
                  <span className="text-xs text-danger">{errors.cityId.message}</span>
                ) : null}
              </label>
            </div>

            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('field.address')}
                <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
                  {t('optionalBadge')}
                </span>
              </span>
              <Input
                type="text"
                maxLength={200}
                placeholder={t('placeholder.address')}
                invalid={!!errors.address}
                {...register('address', {
                  onBlur: () => setMapAddress(getValues('address') ?? ''),
                })}
              />
              {errors.address ? (
                <span className="text-xs text-danger">{errors.address.message}</span>
              ) : (
                <span className="text-xs text-neutral-500">{t('address.hint')}</span>
              )}
            </label>

            {/* Скрытые поля держат координаты в состоянии RHF: так они попадают
                в payload при создании/редактировании и видны в тестах. */}
            <input type="hidden" {...register('lat')} />
            <input type="hidden" {...register('lng')} />

            <MapPointPicker
              apiKey={mapsKey}
              center={mapCenter}
              initialPoint={
                typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null
              }
              canReset={!initialListing}
              labels={{
                open: t('address.pickOnMap'),
                loading: t('address.mapLoading'),
                hint: t('address.pickHint'),
                reset: t('address.resetPoint'),
                error: t('address.mapUnavailable'),
                selected: t('address.pointSelected'),
              }}
              onPointChange={(point) => {
                setValue('lat', point?.lat, { shouldValidate: true, shouldDirty: true });
                setValue('lng', point?.lng, { shouldValidate: true, shouldDirty: true });
              }}
            />

            <div className="flex flex-col gap-1.5">
              <span className="text-sm text-neutral-700">{t('address.mapTitle')}</span>
              <ListingMap
                location={{
                  lat: typeof lat === 'number' ? lat : (initialListing?.lat ?? null),
                  lng: typeof lng === 'number' ? lng : (initialListing?.lng ?? null),
                  address: mapAddress,
                  cityName: previewCityName,
                  regionName,
                }}
                title={t('address.mapTitle')}
                openLabel={t('address.openInMap')}
              />
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {t('section.promotion')}
            </h2>
            <p className="text-sm text-neutral-600">{t('promotionHint')}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-neutral-200 bg-white p-3">
                <input
                  type="checkbox"
                  aria-label={t('promotion.urgent')}
                  className="mt-1 h-4 w-4 rounded-sm text-brand-red-500"
                  checked={promoUrgent}
                  disabled={!credits || credits.balances.URGENT < 1}
                  onChange={(event) => setPromoUrgent(event.target.checked)}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                    <Flame className="h-4 w-4 text-danger-600" aria-hidden />
                    {t('promotion.urgent')}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {t('promotion.available', { count: credits?.balances.URGENT ?? 0 })}
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-neutral-200 bg-white p-3">
                <input
                  type="checkbox"
                  aria-label={t('promotion.top')}
                  className="mt-1 h-4 w-4 rounded-sm text-warning-600"
                  checked={promoTop}
                  disabled={!credits || credits.balances.TOP < 1}
                  onChange={(event) => setPromoTop(event.target.checked)}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                    <Star className="h-4 w-4 text-warning-600" aria-hidden />
                    {t('promotion.top')}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {t('promotion.available', { count: credits?.balances.TOP ?? 0 })}
                  </span>
                </span>
              </label>
            </div>
            <Link
              href="/me/bonuses"
              className="text-sm font-medium text-theme-blue-700 hover:underline"
            >
              {t('promotion.all')}
            </Link>
          </section>

          {serverError ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md bg-danger/10 p-3 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {serverError}
            </p>
          ) : null}

          {phoneNotVerified ? (
            <div className="flex flex-col gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900 sm:flex-row sm:items-center sm:justify-between">
              <span>{t('errors.phoneNotVerifiedHint')}</span>
              <Button asChild variant="secondary" size="sm">
                <Link href={`/verify-phone?next=${encodeURIComponent('/me/listings')}`}>
                  {t('errors.verifyPhone')}
                </Link>
              </Button>
            </div>
          ) : null}

          {emailNotVerified ? (
            <div className="flex flex-col gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900 sm:flex-row sm:items-center sm:justify-between">
              <span>{t('errors.emailNotVerifiedHint')}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={emailResent}
                onClick={() => {
                  void authApi
                    .resendMyEmail()
                    .then(() => setEmailResent(true))
                    .catch(() => setServerError(tc('errorGeneric')));
                }}
              >
                {emailResent ? t('errors.emailSent') : t('errors.resendEmail')}
              </Button>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-4">
            <Link
              href={initialListing ? `/listing/${initialListing.shortId}` : '/me'}
              className="text-sm text-neutral-600 hover:underline"
            >
              {tc('back')}
            </Link>
            <Button type="submit" disabled={isSubmitting} data-testid="listing-publish">
              {isSubmitting ? tc('submitting') : t('publish')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
