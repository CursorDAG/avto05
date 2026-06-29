'use client';

// [track-W13] i18n-обёртка над PartConditionBadge из @avto05/ui.
import { PartConditionBadge as UIBadge, type PartConditionKind } from '@avto05/ui';
import { useTranslations } from 'next-intl';

export type { PartConditionKind };

export function PartConditionBadge({
  condition,
  className,
}: {
  condition: PartConditionKind;
  className?: string;
}) {
  const t = useTranslations('parts.form.condition');
  return (
    <UIBadge condition={condition} className={className}>
      {t(condition)}
    </UIBadge>
  );
}
