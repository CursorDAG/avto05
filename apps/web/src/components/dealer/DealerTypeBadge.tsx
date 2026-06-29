import { DealerTypeBadge as UIDealerTypeBadge } from '@avto05/ui';
import type { DealerType } from '@avto05/types';
import { useTranslations } from 'next-intl';

// [track-W14] dealer-type-badge — i18n-обёртка над презентационным компонентом
// из @avto05/ui. Storybook-story и визуальные варианты живут в packages/ui.

export interface DealerTypeBadgeProps {
  type: DealerType;
  className?: string;
}

export function DealerTypeBadge({ type, className }: DealerTypeBadgeProps) {
  const t = useTranslations('dealer.type');
  return (
    <UIDealerTypeBadge type={type} className={className}>
      {t(type)}
    </UIDealerTypeBadge>
  );
}
