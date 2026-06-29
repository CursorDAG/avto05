import type { Meta, StoryObj } from '@storybook/react';

import { PartsCategoryCard } from './PartsCategoryCard';

const meta: Meta<typeof PartsCategoryCard> = {
  title: 'Parts/PartsCategoryCard',
  component: PartsCategoryCard,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof PartsCategoryCard>;

export const Engine: Story = {
  args: { slug: 'parts/engine', label: 'Двигатель', href: '#' },
};
export const Brakes: Story = {
  args: { slug: 'parts/brakes', label: 'Тормоза', href: '#' },
};
export const WheelsTires: Story = {
  args: { slug: 'parts/wheels-tires', label: 'Колёса и шины', href: '#' },
};
export const Grid: Story = {
  render: () => (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[
        ['parts/engine', 'Двигатель'],
        ['parts/brakes', 'Тормоза'],
        ['parts/body', 'Кузов'],
        ['parts/electrical', 'Электрика'],
      ].map(([slug, label]) => (
        <PartsCategoryCard key={slug} slug={slug} label={label} href="#" />
      ))}
    </div>
  ),
};
