// [track-W14] Презентационный бейдж типа дилера. Без i18n — потребитель
// (apps/web) передаёт уже переведённый label через `children`.
import { type ReactNode } from 'react';

import { cn } from '../lib/cn';

export type DealerTypeKind = 'DEALERSHIP' | 'DISMANTLING' | 'PARTS_SHOP' | 'SERVICE_STATION';

const VARIANT_CLASSES: Record<DealerTypeKind, string> = {
  DEALERSHIP: 'bg-brand-red-50 text-brand-red-700 ring-brand-red-200',
  DISMANTLING: 'bg-sky-50 text-sky-700 ring-sky-200',
  PARTS_SHOP: 'bg-sky-50 text-sky-700 ring-sky-200',
  SERVICE_STATION: 'bg-slate-100 text-slate-700 ring-slate-200',
};

export interface DealerTypeBadgeProps {
  type: DealerTypeKind;
  className?: string;
  children: ReactNode;
}

export function DealerTypeBadge({ type, className, children }: DealerTypeBadgeProps) {
  return (
    <span
      data-testid="dealer-type-badge"
      data-dealer-type={type}
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        VARIANT_CLASSES[type],
        className,
      )}
    >
      {children}
    </span>
  );
}
