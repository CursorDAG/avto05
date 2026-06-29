import type { Meta, StoryObj } from '@storybook/react';

import { DealerTypeBadge } from './DealerTypeBadge';

const LABELS = {
  DEALERSHIP: 'Автосалон',
  DISMANTLING: 'Авторазборка',
  PARTS_SHOP: 'Магазин запчастей',
  SERVICE_STATION: 'СТО',
} as const;

const meta: Meta<typeof DealerTypeBadge> = {
  title: 'Components/DealerTypeBadge',
  component: DealerTypeBadge,
  argTypes: {
    type: {
      control: 'select',
      options: ['DEALERSHIP', 'DISMANTLING', 'PARTS_SHOP', 'SERVICE_STATION'],
    },
  },
  args: { type: 'DEALERSHIP', children: LABELS.DEALERSHIP },
};

export default meta;
type Story = StoryObj<typeof DealerTypeBadge>;

export const Dealership: Story = { args: { type: 'DEALERSHIP', children: LABELS.DEALERSHIP } };
export const Dismantling: Story = { args: { type: 'DISMANTLING', children: LABELS.DISMANTLING } };
export const PartsShop: Story = { args: { type: 'PARTS_SHOP', children: LABELS.PARTS_SHOP } };
export const ServiceStation: Story = {
  args: { type: 'SERVICE_STATION', children: LABELS.SERVICE_STATION },
};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <DealerTypeBadge type="DEALERSHIP">{LABELS.DEALERSHIP}</DealerTypeBadge>
      <DealerTypeBadge type="DISMANTLING">{LABELS.DISMANTLING}</DealerTypeBadge>
      <DealerTypeBadge type="PARTS_SHOP">{LABELS.PARTS_SHOP}</DealerTypeBadge>
      <DealerTypeBadge type="SERVICE_STATION">{LABELS.SERVICE_STATION}</DealerTypeBadge>
    </div>
  ),
};
