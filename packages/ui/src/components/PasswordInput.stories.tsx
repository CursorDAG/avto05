import type { Meta, StoryObj } from '@storybook/react';

import { PasswordInput } from './PasswordInput';

const meta: Meta<typeof PasswordInput> = {
  title: 'Inputs/PasswordInput',
  component: PasswordInput,
  args: { placeholder: 'Введите пароль' },
};
export default meta;

type Story = StoryObj<typeof PasswordInput>;

export const Idle: Story = {};
export const WithError: Story = { args: { invalid: true, defaultValue: '12' } };
export const Disabled: Story = { args: { disabled: true } };
