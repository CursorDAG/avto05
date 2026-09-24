import type { Meta, StoryObj } from '@storybook/react';

import { CaptchaWidget } from './CaptchaWidget';

const meta: Meta<typeof CaptchaWidget> = {
  title: 'Inputs/CaptchaWidget',
  component: CaptchaWidget,
  args: { onToken: () => undefined },
};
export default meta;

type Story = StoryObj<typeof CaptchaWidget>;

export const Slider: Story = {
  parameters: {
    docs: { description: { story: 'Одноразовая slider-CAPTCHA с серверным challenge.' } },
  },
};
