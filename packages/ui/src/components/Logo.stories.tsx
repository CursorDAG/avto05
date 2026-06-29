import type { Meta, StoryObj } from '@storybook/react';

import { Logo } from './Logo';

const meta: Meta<typeof Logo> = {
  title: 'Components/Logo',
  component: Logo,
  args: { width: 240 },
};

export default meta;
type Story = StoryObj<typeof Logo>;

export const Default: Story = {};
export const Small: Story = { args: { width: 96 } };
export const Large: Story = { args: { width: 480 } };

export const Mark: Story = {
  args: { variant: 'mark', width: 64 },
};

export const MonoDark: Story = {
  args: { variant: 'mono-dark', width: 240 },
};

export const MonoLight: Story = {
  args: { variant: 'mono-light', width: 240 },
  render: (args) => (
    <div className="bg-brand-black-900 p-6">
      <Logo {...args} />
    </div>
  ),
};

export const OnDark: Story = {
  parameters: { backgrounds: { default: 'dark' } },
  render: (args) => (
    <div className="bg-brand-black-900 p-6">
      <Logo {...args} variant="mono-light" />
    </div>
  ),
};
