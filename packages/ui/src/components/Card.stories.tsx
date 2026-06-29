import type { Meta, StoryObj } from '@storybook/react';

import { Badge } from './Badge';
import { Button } from './Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './Card';

const meta: Meta<typeof Card> = {
  title: 'Components/Card',
  component: Card,
  argTypes: {
    variant: { control: 'select', options: ['default', 'elevated', 'flat', 'interactive'] },
    padding: { control: 'select', options: ['none', 'sm', 'md', 'lg'] },
  },
};

export default meta;
type Story = StoryObj<typeof Card>;

export const Default: Story = {
  render: (args) => (
    <Card {...args} className="max-w-sm">
      <CardHeader>
        <CardTitle>BMW X5 xDrive40i</CardTitle>
        <CardDescription>2023, 18 500 км, Махачкала</CardDescription>
      </CardHeader>
      <CardContent>
        <span className="text-2xl font-bold tnum">7 250 000 ₽</span>
      </CardContent>
      <CardFooter>
        <Badge variant="verified">Проверено</Badge>
        <Button size="sm">Подробнее</Button>
      </CardFooter>
    </Card>
  ),
};

export const Elevated: Story = {
  ...Default,
  args: { variant: 'elevated' },
};

export const Flat: Story = {
  ...Default,
  args: { variant: 'flat' },
};

export const Interactive: Story = {
  ...Default,
  args: { variant: 'interactive' },
};

export const NoPadding: Story = {
  ...Default,
  args: { padding: 'none' },
};
