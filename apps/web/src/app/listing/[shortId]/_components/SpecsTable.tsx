import type { ListingDto } from '@avto05/types';
import { useTranslations } from 'next-intl';

import { BodyTypeIcon } from '@/components/icons/BodyTypeIcon';
import { formatVolume } from '@/lib/format-engine';

interface SpecsTableProps {
  listing: ListingDto;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(value);
}

function maskVin(vin: string): string {
  if (vin.length <= 4) return vin;
  return `${vin.slice(0, vin.length - 5)}*****`;
}

function maskPlate(plate: string): string {
  // Простая обфускация: оставляем первый символ и хвост (регион).
  const trimmed = plate.replace(/\s+/g, ' ').trim();
  if (trimmed.length <= 3) return trimmed;
  const last2 = trimmed.slice(-2);
  return `${trimmed[0] ?? ''}*** ** ${last2}`;
}

interface SpecRowProps {
  label: string;
  value: React.ReactNode;
}

function SpecRow({ label, value }: SpecRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-neutral-100 py-2.5 last:border-b-0 sm:flex-col sm:items-start sm:gap-1">
      <dt className="shrink-0 text-sm text-neutral-500">{label}</dt>
      <dd className="text-right text-sm font-medium text-neutral-900 sm:text-left">{value}</dd>
    </div>
  );
}

export function SpecsTable({ listing }: SpecsTableProps) {
  const t = useTranslations('listing.detail.specs');
  const tBody = useTranslations('listing.create.enum.bodyType');
  const tFuel = useTranslations('listing.create.enum.fuelType');
  const tTrans = useTranslations('listing.create.enum.transmission');
  const tDrive = useTranslations('listing.create.enum.drive');
  const tCond = useTranslations('listing.create.enum.condition');

  const empty = t('empty');
  const yesText = t('yes');

  const rows: Array<{ label: string; value: React.ReactNode } | null> = [
    listing.year !== null
      ? { label: t('year'), value: String(listing.year) }
      : null,
    listing.generationName
      ? { label: t('generation'), value: listing.generationName }
      : null,
    listing.mileage !== null
      ? { label: t('mileage'), value: t('mileageUnit', { value: formatNumber(listing.mileage) }) }
      : null,
    listing.bodyType
      ? {
          label: t('bodyType'),
          value: (
            <span className="inline-flex items-center gap-2">
              <BodyTypeIcon
                type={listing.bodyType}
                size={18}
                className="shrink-0 text-neutral-500"
                aria-hidden
              />
              <span>{tBody(listing.bodyType)}</span>
            </span>
          ),
        }
      : null,
    listing.engineVolume !== undefined && listing.engineVolume !== null
      ? {
          label: t('engineVolume'),
          value: t('engineVolumeUnit', { value: formatVolume(listing.engineVolume) }),
        }
      : null,
    listing.enginePower !== undefined && listing.enginePower !== null
      ? {
          label: t('enginePower'),
          value: t('enginePowerUnit', { value: String(listing.enginePower) }),
        }
      : null,
    listing.fuelType ? { label: t('fuelType'), value: tFuel(listing.fuelType) } : null,
    listing.transmission
      ? { label: t('transmission'), value: tTrans(listing.transmission) }
      : null,
    listing.drive ? { label: t('drive'), value: tDrive(listing.drive) } : null,
    listing.color ? { label: t('color'), value: listing.color } : null,
    listing.condition ? { label: t('condition'), value: tCond(listing.condition) } : null,
    {
      label: t('customs'),
      value:
        listing.vehicleAccounting === 'RU'
          ? yesText
          : listing.vehicleAccounting === 'KG_GTD'
            ? 'Кыргызский учет — ГТД'
            : listing.vehicleAccounting === 'KG_TPO'
              ? 'Кыргызский учет — ТПО'
              : 'Кыргызский учет — квота',
    },
    listing.ownersCount !== undefined && listing.ownersCount !== null
      ? { label: t('owners'), value: String(listing.ownersCount) }
      : null,
    listing.ptsType
      ? {
          label: t('pts'),
          value: t(`ptsType.${listing.ptsType}` as 'ptsType.ORIGINAL'),
        }
      : null,
    listing.vin
      ? {
          label: t('vin'),
          value: <span className="font-mono">{maskVin(listing.vin)}</span>,
        }
      : null,
    listing.govPlate
      ? {
          label: t('govPlate'),
          value: <span className="font-mono">{maskPlate(listing.govPlate)}</span>,
        }
      : null,
  ];

  const visible = rows.filter((r): r is { label: string; value: React.ReactNode } => r !== null);
  if (visible.length === 0) {
    return (
      <section aria-labelledby="specs-title" className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 id="specs-title" className="text-lg font-semibold text-neutral-900">
          {t('title')}
        </h2>
        <p className="mt-2 text-sm text-neutral-500">{empty}</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="specs-title" className="rounded-xl border border-neutral-200 bg-white p-5">
      <h2 id="specs-title" className="mb-3 text-lg font-semibold text-neutral-900">
        {t('title')}
      </h2>
      <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
        {visible.map((row) => (
          <SpecRow key={row.label} label={row.label} value={row.value} />
        ))}
      </dl>
    </section>
  );
}
