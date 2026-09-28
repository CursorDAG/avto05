// [track-W13] Презентационный бейдж состояния запчасти. Без i18n — потребитель
// (apps/web) передаёт уже переведённый label через `children`.
import { type ReactNode } from 'react';

import { cn } from '../lib/cn';

export type PartConditionKind = 'NEW' | 'USED' | 'REFURBISHED' | 'FOR_REPAIR';

const VARIANT_CLASSES: Record<PartConditionKind, string> = {
  NEW: 'bg-success-50 text-success-700 ring-success-200',
  USED: 'bg-info-50 text-info-700 ring-info-200',
  REFURBISHED: 'bg-warning-50 text-warning-700 ring-warning-200',
  FOR_REPAIR: 'bg-neutral-100 text-neutral-700 ring-neutral-200',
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
