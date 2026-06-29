// [track-W13] Презентационный бейдж состояния запчасти. Без i18n — потребитель
// (apps/web) передаёт уже переведённый label через `children`.
import { type ReactNode } from 'react';

import { cn } from '../lib/cn';

export type PartConditionKind = 'NEW' | 'USED' | 'REFURBISHED' | 'FOR_REPAIR';

const VARIANT_CLASSES: Record<PartConditionKind, string> = {
  NEW: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  USED: 'bg-sky-50 text-sky-700 ring-sky-200',
  REFURBISHED: 'bg-amber-50 text-amber-700 ring-amber-200',
  FOR_REPAIR: 'bg-slate-100 text-slate-700 ring-slate-200',
};

export interface PartConditionBadgeProps {
  condition: PartConditionKind;
  className?: string;
  children: ReactNode;
}

export function PartConditionBadge({ condition, className, children }: PartConditionBadgeProps) {
  return (
    <span
      data-testid="part-condition-badge"
      data-condition={condition}
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        VARIANT_CLASSES[condition],
        className,
      )}
    >
      {children}
    </span>
  );
}
