'use client';

// [track-W13] Шаг 3 формы: атрибуты запчасти. Базовые поля (condition/originality/
// partNumber/partBrand) — top-level scalar колонки Listing. Для kind=WHEEL и
// категорий parts/wheels-tires/* — дополнительные поля шин/дисков, валидируются
// через @avto05/validators wheelTireSchema на submit.
import { Input, cn } from '@avto05/ui';
import { normalizePartNumber } from '@avto05/validators';
import { useTranslations } from 'next-intl';

const PART_CONDITIONS = ['NEW', 'USED', 'REFURBISHED', 'FOR_REPAIR'] as const;
const PART_ORIGINALITIES = ['OEM', 'ORIGINAL', 'AFTERMARKET', 'UNKNOWN'] as const;
type Season = 'SUMMER' | 'WINTER' | 'ALL_SEASON';

const selectClass = cn(
  'flex h-10 w-full rounded-md border bg-white px-3 text-base text-neutral-900',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
);

export interface PartAttributesValue {
  partCondition: (typeof PART_CONDITIONS)[number] | '';
  partOriginality: (typeof PART_ORIGINALITIES)[number] | '';
  partNumber: string;
  partBrand: string;
  wheel?: {
    diameter?: number;
    width?: number;
    profile?: number;
    loadIndex?: number;
    speedIndex?: string;
    season?: Season;
    pcd?: string;
    offset?: number;
  };
}

export interface AttributesFormProps {
  kind: 'PART' | 'WHEEL';
  value: PartAttributesValue;
  onChange: (next: PartAttributesValue) => void;
  errors?: Partial<Record<keyof PartAttributesValue | `wheel.${string}`, string>>;
}

export function AttributesForm({ kind, value, onChange, errors }: AttributesFormProps) {
  const t = useTranslations('parts.form');
  const tCond = useTranslations('parts.form.condition');
  const tOrig = useTranslations('parts.form.originality');

  const set = <K extends keyof PartAttributesValue>(key: K, v: PartAttributesValue[K]): void => {
    onChange({ ...value, [key]: v });
  };

  const setWheel = (key: keyof NonNullable<PartAttributesValue['wheel']>, v: unknown): void => {
    onChange({ ...value, wheel: { ...(value.wheel ?? {}), [key]: v } });
  };

  const partNumberPreview = value.partNumber ? normalizePartNumber(value.partNumber) : '';

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-700">
            {t('condition.label')} <span className="text-danger">*</span>
          </span>
          <select
            className={cn(
              selectClass,
              errors?.partCondition ? 'border-danger' : 'border-neutral-200',
            )}
            value={value.partCondition}
            onChange={(e) =>
              set('partCondition', e.target.value as PartAttributesValue['partCondition'])
            }
            data-testid="part-condition"
            aria-invalid={!!errors?.partCondition || undefined}
          >
            <option value="">—</option>
            {PART_CONDITIONS.map((v) => (
              <option key={v} value={v}>
                {tCond(v)}
              </option>
            ))}
          </select>
          {errors?.partCondition ? (
            <span className="text-xs text-danger">{errors.partCondition}</span>
          ) : null}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="flex items-center gap-2 text-neutral-700">
            {t('originality.label')}
            <OptionalBadge />
          </span>
          <select
            className={cn(selectClass, 'border-neutral-200')}
            value={value.partOriginality}
            onChange={(e) =>
              set('partOriginality', e.target.value as PartAttributesValue['partOriginality'])
            }
            data-testid="part-originality"
          >
            <option value="">—</option>
            {PART_ORIGINALITIES.map((v) => (
              <option key={v} value={v}>
                {tOrig(v)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="flex items-center gap-2 text-neutral-700">
            {t('partNumber.label')}
            <OptionalBadge />
          </span>
          <Input
            placeholder={t('partNumber.placeholder')}
            value={value.partNumber}
            onChange={(e) => set('partNumber', e.target.value)}
            data-testid="part-number"
            invalid={!!errors?.partNumber}
          />
          {value.partNumber && partNumberPreview !== value.partNumber.toUpperCase() ? (
            <span className="text-xs text-neutral-500">
              {t('partNumber.preview', { normalized: partNumberPreview })}
            </span>
          ) : null}
          {errors?.partNumber ? (
            <span className="text-xs text-danger">{errors.partNumber}</span>
          ) : null}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="flex items-center gap-2 text-neutral-700">
            {t('partBrand.label')}
            <OptionalBadge />
          </span>
          <Input
            placeholder={t('partBrand.placeholder')}
            value={value.partBrand}
            onChange={(e) => set('partBrand', e.target.value)}
            data-testid="part-brand"
          />
        </label>
      </div>

      {kind === 'WHEEL' ? (
        <fieldset className="rounded-md border border-neutral-200 bg-white p-4">
          <legend className="px-2 text-sm font-semibold text-neutral-700">
            {t('wheel.diameter')} / {t('wheel.width')}
          </legend>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-700">
                {t('wheel.diameter')} <span className="text-danger">*</span>
              </span>
              <Input
                type="number"
                inputMode="numeric"
                value={value.wheel?.diameter ?? ''}
                onChange={(e) =>
                  setWheel('diameter', e.target.value ? Number(e.target.value) : undefined)
                }
                invalid={!!errors?.['wheel.diameter']}
                data-testid="wheel-diameter"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-700">
                {t('wheel.width')} <span className="text-danger">*</span>
              </span>
              <Input
                type="number"
                inputMode="numeric"
                value={value.wheel?.width ?? ''}
                onChange={(e) =>
                  setWheel('width', e.target.value ? Number(e.target.value) : undefined)
                }
                invalid={!!errors?.['wheel.width']}
                data-testid="wheel-width"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('wheel.profile')} <OptionalBadge />
              </span>
              <Input
                type="number"
                inputMode="numeric"
                value={value.wheel?.profile ?? ''}
                onChange={(e) =>
                  setWheel('profile', e.target.value ? Number(e.target.value) : undefined)
                }
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('wheel.loadIndex')} <OptionalBadge />
              </span>
              <Input
                type="number"
                inputMode="numeric"
                value={value.wheel?.loadIndex ?? ''}
                onChange={(e) =>
                  setWheel('loadIndex', e.target.value ? Number(e.target.value) : undefined)
                }
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('wheel.speedIndex')} <OptionalBadge />
              </span>
              <Input
                value={value.wheel?.speedIndex ?? ''}
                onChange={(e) => setWheel('speedIndex', e.target.value || undefined)}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('wheel.season')} <OptionalBadge />
              </span>
              <select
                className={cn(selectClass, 'border-neutral-200')}
                value={value.wheel?.season ?? ''}
                onChange={(e) =>
                  setWheel(
                    'season',
                    (e.target.value || undefined) as 'SUMMER' | 'WINTER' | 'ALL_SEASON' | undefined,
                  )
                }
              >
                <option value="">—</option>
                <option value="SUMMER">{t('wheel.seasonSummer')}</option>
                <option value="WINTER">{t('wheel.seasonWinter')}</option>
                <option value="ALL_SEASON">{t('wheel.seasonAll')}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('wheel.pcd')} <OptionalBadge />
              </span>
              <Input
                value={value.wheel?.pcd ?? ''}
                onChange={(e) => setWheel('pcd', e.target.value || undefined)}
                placeholder="5x112"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-1 text-neutral-700">
                {t('wheel.offset')} <OptionalBadge />
              </span>
              <Input
                type="number"
                inputMode="numeric"
                value={value.wheel?.offset ?? ''}
                onChange={(e) =>
                  setWheel('offset', e.target.value ? Number(e.target.value) : undefined)
                }
              />
            </label>
          </div>
        </fieldset>
      ) : null}
    </div>
  );
}

function OptionalBadge() {
  const t = useTranslations('parts.form');
  return (
    <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-neutral-500">
      {t('optionalBadge')}
    </span>
  );
}
