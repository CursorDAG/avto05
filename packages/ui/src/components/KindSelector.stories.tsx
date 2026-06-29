import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';

import { KindSelector, type ListingKindOption } from './KindSelector';

const meta: Meta<typeof KindSelector> = {
  title: 'Parts/KindSelector',
  component: KindSelector,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof KindSelector>;

const OPTIONS = [
  { value: 'VEHICLE' as const, label: 'Авто' },
  { value: 'PART' as const, label: 'Запчасть' },
  { value: 'WHEEL' as const, label: 'Шины и диски' },
];

function Demo({ initial }: { initial: ListingKindOption }) {
  const [v, setV] = useState<ListingKindOption>(initial);
  return <KindSelector title="Что продаёте?" options={OPTIONS} value={v} onChange={setV} />;
}

export const Vehicle: Story = { render: () => <Demo initial="VEHICLE" /> };
export const Part: Story = { render: () => <Demo initial="PART" /> };
export const Wheel: Story = { render: () => <Demo initial="WHEEL" /> };
