import type { Meta, StoryObj } from '@storybook/react';

import { CompatibilityPickerPreview } from './CompatibilityPicker';

const meta: Meta<typeof CompatibilityPickerPreview> = {
  title: 'Parts/CompatibilityPicker',
  component: CompatibilityPickerPreview,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof CompatibilityPickerPreview>;

const LABELS = {
  addButton: '+ Добавить совместимость',
  removeAria: 'Удалить',
  brand: 'Марка',
  model: 'Модель',
  generation: 'Поколение',
  yearFrom: 'Год от',
  yearTo: 'Год до',
  empty: 'Совместимость не добавлена',
};

export const Empty: Story = { args: { labels: LABELS, rows: [] } };
export const SingleItem: Story = {
  args: {
    labels: LABELS,
    rows: [{ brandName: 'BMW', modelName: '3 Series', generationName: 'F30', yearFrom: 2012, yearTo: 2018 }],
  },
};
export const MultipleItems: Story = {
  args: {
    labels: LABELS,
    rows: [
      { brandName: 'BMW', modelName: '3 Series', generationName: 'F30', yearFrom: 2012, yearTo: 2018 },
      { brandName: 'BMW', modelName: '5 Series', generationName: 'F10', yearFrom: 2010, yearTo: 2017 },
      { brandName: 'BMW', modelName: 'X3', generationName: 'F25', yearFrom: 2010, yearTo: 2017 },
    ],
  },
};
export const VinDecoded: Story = {
  args: {
    labels: LABELS,
    vinHint: 'VIN декодирован: BMW 3 Series 2015',
    rows: [{ brandName: 'BMW', modelName: '3 Series', generationName: 'F30', yearFrom: 2015, yearTo: 2015 }],
  },
};
