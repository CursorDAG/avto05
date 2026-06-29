import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';

import { OtpInput, type OtpInputProps } from './OtpInput';

const meta: Meta<typeof OtpInput> = {
  title: 'Inputs/OtpInput',
  component: OtpInput,
};
export default meta;

type Story = StoryObj<typeof OtpInput>;

function ControlledOtp(args: Partial<OtpInputProps>) {
  const [v, setV] = useState('');
  return <OtpInput {...args} value={v} onChange={setV} />;
}

export const Idle: Story = {
  render: (args) => <ControlledOtp {...args} />,
};

export const Prefilled: Story = {
  render: (args) => <OtpInput {...args} value="123" />,
};

export const WithError: Story = {
  render: (args) => <OtpInput {...args} value="123456" invalid />,
};

export const Disabled: Story = {
  render: (args) => <OtpInput {...args} disabled value="123" />,
};
