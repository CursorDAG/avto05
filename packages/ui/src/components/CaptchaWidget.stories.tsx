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
    docs: {
      description: {
        story:
          'Пазл-капча: картинку с вырезом рисует API (GET /auth/captcha), позицию проверяет ' +
          'POST /auth/captcha/verify и выдаёт одноразовый пропуск. Без запущенного API виджет ' +
          'показывает состояние «Проверка недоступна».',
      },
    },
  },
};
