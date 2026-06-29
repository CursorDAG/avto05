import type { Meta, StoryObj } from '@storybook/react';

import { Badge } from './Badge';

const meta: Meta<typeof Badge> = {
  title: 'Components/Badge',
  component: Badge,
  args: { children: 'TOP' },
  argTypes: {
    variant: {
      control: 'select',
      options: ['top', 'premium', 'verified', 'new', 'dealer', 'neutral'],
    },
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
  },
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const Default: Story = {};
export const Top: Story = { args: { variant: 'top', children: 'ТОП' } };
export const Premium: Story = { args: { variant: 'premium', children: 'PREMIUM' } };
export const Verified: Story = { args: { variant: 'verified', children: 'Проверенный продавец' } };
export const New: Story = { args: { variant: 'new', children: 'NEW' } };
export const Dealer: Story = { args: { variant: 'dealer', children: 'Автодилер' } };
export const Neutral: Story = { args: { variant: 'neutral', children: 'Б/у' } };

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Badge variant="top">ТОП</Badge>
      <Badge variant="premium">PREMIUM</Badge>
      <Badge variant="verified">Проверено</Badge>
      <Badge variant="new">NEW</Badge>
      <Badge variant="dealer">Автодилер</Badge>
      <Badge variant="neutral">Б/у</Badge>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Badge size="sm" variant="top">sm</Badge>
      <Badge size="md" variant="top">md</Badge>
      <Badge size="lg" variant="top">lg</Badge>
    </div>
  ),
};
