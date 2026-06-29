import type { Meta, StoryObj } from '@storybook/react';

import { Input } from './Input';

const meta: Meta<typeof Input> = {
  title: 'Components/Input',
  component: Input,
  args: { placeholder: 'Введите марку' },
  argTypes: {
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
    state: { control: 'select', options: ['default', 'error', 'success'] },
    disabled: { control: 'boolean' },
    invalid: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {};
export const WithValue: Story = { args: { defaultValue: 'BMW X5' } };
export const SmallSize: Story = { args: { size: 'sm' } };
export const LargeSize: Story = { args: { size: 'lg' } };
export const Error: Story = { args: { invalid: true, defaultValue: 'invalid' } };
export const Success: Story = { args: { state: 'success', defaultValue: 'A123BC05' } };
export const Disabled: Story = { args: { disabled: true, defaultValue: 'disabled' } };
export const Password: Story = { args: { type: 'password', defaultValue: 'secret' } };

export const Labelled: Story = {
  render: (args) => (
    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">
      Марка
      <Input {...args} aria-label="Марка автомобиля" />
    </label>
  ),
};
