// [track-W13] Презентационная версия CompatibilityPicker для Storybook
// (без зависимости от API). Полная версия живёт в apps/web с VIN-декодером.
import { Trash2 } from 'lucide-react';

import { cn } from '../lib/cn';

export interface CompatibilityRowData {
  brandName?: string;
  modelName?: string;
  generationName?: string;
  yearFrom?: number;
  yearTo?: number;
}

export interface CompatibilityPickerProps {
  labels: {
    addButton: string;
    removeAria: string;
    brand: string;
    model: string;
    generation: string;
    yearFrom: string;
    yearTo: string;
    empty: string;
  };
  rows: CompatibilityRowData[];
  vinHint?: string | null;
  className?: string;
}

export function CompatibilityPickerPreview({
  labels,
  rows,
  vinHint,
  className,
}: CompatibilityPickerProps) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="rounded-md border border-neutral-200 bg-white p-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-700">VIN</span>
          <input
            disabled
            placeholder="WAUZZZ8K9CA123456"
            className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-base text-neutral-900"
          />
        </label>
        {vinHint ? <p className="mt-2 text-xs text-neutral-600">{vinHint}</p> : null}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">{labels.empty}</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {rows.map((row, i) => (
          <li
            key={i}
            className="grid grid-cols-1 gap-3 rounded-md border border-neutral-200 bg-white p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <Field label={labels.brand} value={row.brandName ?? ''} />
            <Field label={labels.model} value={row.modelName ?? ''} />
            <Field label={labels.generation} value={row.generationName ?? ''} />
            <div className="flex items-end gap-2">
              <Field label={labels.yearFrom} value={row.yearFrom ? String(row.yearFrom) : ''} />
              <Field label={labels.yearTo} value={row.yearTo ? String(row.yearTo) : ''} />
              <button
                type="button"
                aria-label={labels.removeAria}
                className="self-end rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="self-start rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-900 hover:border-primary/40"
      >
        {labels.addButton}
      </button>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-neutral-700">{label}</span>
      <input
        readOnly
        value={value}
        className="h-10 rounded-md border border-neutral-200 bg-neutral-50 px-3 text-base text-neutral-900"
      />
    </label>
  );
}
