import type { Meta, StoryObj } from '@storybook/react';

import { PartNumberChip } from './PartNumberChip';

const meta: Meta<typeof PartNumberChip> = {
  title: 'Parts/PartNumberChip',
  component: PartNumberChip,
  parameters: { layout: 'centered' },
};

export default meta;
type Story = StoryObj<typeof PartNumberChip>;

export const Short: Story = {
  args: { value: 'A4B5C6' },
};
export const Long: Story = {
  args: { value: '06H103063M' },
};
