import type { Meta, StoryObj } from '@storybook/react';

import { CaptchaWidget } from './CaptchaWidget';

const meta: Meta<typeof CaptchaWidget> = {
  title: 'Inputs/CaptchaWidget',
  component: CaptchaWidget,
  args: { onToken: () => undefined },
};
export default meta;

type Story = StoryObj<typeof CaptchaWidget>;

export const DevSkip: Story = {
  args: { siteKey: undefined },
  parameters: {
    docs: { description: { story: 'Без siteKey рендерится dev-кнопка пропуска капчи.' } },
  },
};

export const WithSiteKey: Story = {
  args: { siteKey: 'ysc1_dev_test_site_key' },
  parameters: {
    docs: {
      description: {
        story: 'С реальным siteKey: подгружает Yandex SmartCaptcha JS и рендерит виджет.',
      },
    },
  },
};
