// [track-W13] Storybook stories для PartConditionBadge.
import type { Meta, StoryObj } from '@storybook/react';

import { PartConditionBadge, type PartConditionKind } from './PartConditionBadge';

const meta: Meta<typeof PartConditionBadge> = {
  title: 'Parts/PartConditionBadge',
  component: PartConditionBadge,
  parameters: { layout: 'centered' },
};

export default meta;
type Story = StoryObj<typeof PartConditionBadge>;

const LABELS: Record<PartConditionKind, string> = {
  NEW: 'Новое',
  USED: 'Б/у',
  REFURBISHED: 'Восстановленное',
  FOR_REPAIR: 'Под восстановление',
};

export const New: Story = {
  args: { condition: 'NEW', children: LABELS.NEW },
};
export const Used: Story = {
  args: { condition: 'USED', children: LABELS.USED },
};
export const Refurbished: Story = {
  args: { condition: 'REFURBISHED', children: LABELS.REFURBISHED },
};
export const ForRepair: Story = {
  args: { condition: 'FOR_REPAIR', children: LABELS.FOR_REPAIR },
};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      {(Object.keys(LABELS) as PartConditionKind[]).map((c) => (
        <PartConditionBadge key={c} condition={c}>
          {LABELS[c]}
        </PartConditionBadge>
      ))}
    </div>
  ),
};
