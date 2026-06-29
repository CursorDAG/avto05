import { getRequestConfig } from 'next-intl/server';

import ru from '../../messages/ru.json';

export const defaultLocale = 'ru' as const;
export const locales = ['ru'] as const;
export type Locale = (typeof locales)[number];

const messagesByLocale = {
  ru,
} as const;

export default getRequestConfig(async () => ({
  locale: defaultLocale,
  messages: messagesByLocale[defaultLocale],
  timeZone: 'Europe/Moscow',
  now: new Date(),
}));
