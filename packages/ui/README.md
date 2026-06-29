# @avto05/ui

UI-библиотека Avto05.ru: Tailwind preset с токенами, базовые компоненты (Button, Input, Card, Badge, Logo), Storybook.

Источник правды по дизайн-токенам — `docs/DESIGN_SYSTEM.md`. Любая правка токенов идёт через PR в `docs/` с пометкой `[contract-change]`.

## Состав

- `tailwind-preset.js` — Tailwind preset (re-export из `@avto05/config/tailwind-preset`).
- `src/styles/globals.css` — базовый CSS с CSS-переменными shadcn/ui под палитру логотипа.
- `src/components/Button.tsx` — `variant`: `primary | secondary | ghost | danger | silver`, `size`: `sm | md | lg`.
- `src/components/Input.tsx` — `size`, `state` (`default | error | success`), `invalid`.
- `src/components/Card.tsx` — `variant`: `default | elevated | flat | interactive`, плюс `CardHeader/Title/Description/Content/Footer`.
- `src/components/Badge.tsx` — `variant`: `top | premium | verified | new | dealer | neutral`.
- `src/components/Logo.tsx` — рендерит `assets/logo/logo-full.jpg`. Принимает проп `as`, чтобы Next.js или другой раннер мог подставить оптимизированный `<Image />`. SVG-версии — TODO для дизайнера.

Все компоненты типизированы (TypeScript strict), используют `cva` для variants и `forwardRef` для совместимости с composition-паттернами. Фокус-стиль — `ring-focus` (красный из брендовой палитры).

## Подключение Tailwind preset

```js
// tailwind.config.js потребителя (apps/web и т.п.)
const preset = require('@avto05/ui/tailwind-preset');

module.exports = {
  presets: [preset],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
};
```

В корневой стиль приложения подключите globals из UI-пакета:

```ts
import '@avto05/ui/styles/globals.css';
```

## Использование компонентов

```tsx
import { Button, Card, CardTitle, Badge, Logo } from '@avto05/ui';
import NextImage from 'next/image';

export function Header() {
  return (
    <header className="flex items-center justify-between p-4">
      <Logo as={NextImage} width={160} />
      <Button variant="primary" size="md">Разместить объявление</Button>
    </header>
  );
}
```

## shadcn/ui

`components.json` настроен под пакет: alias `@/components`, `@/lib/cn`, цвета через CSS-переменные. Чтобы добавить новый shadcn-компонент:

```bash
pnpm --filter @avto05/ui dlx shadcn@latest add dialog
```

После генерации перенесите импорт `cn` на `../lib/cn` и убедитесь, что классы используют только токены из preset (никаких arbitrary values).

## Storybook

Storybook 8 (Vite-builder) живёт прямо в пакете — это короче, чем отдельный `apps/storybook`, и позволяет контрибьюторам работать с UI без сборки соседних приложений. Если в дальнейшем понадобится общий Storybook на несколько пакетов — вынесем в `apps/storybook` без потери совместимости.

```bash
pnpm install
pnpm --filter @avto05/ui storybook        # dev на http://localhost:6006
pnpm --filter @avto05/ui build-storybook  # статическая сборка в storybook-static/
```

Сториз: `src/components/*.stories.tsx`. На каждый компонент — default + все variants + ключевые states (disabled, error, sizes).

## Lint и typecheck

```bash
pnpm --filter @avto05/ui lint
pnpm --filter @avto05/ui typecheck
```

Конфиги — flat ESLint (`@avto05/config/eslint/react`) и `tsconfig` extends `@avto05/config/tsconfig/react-library.json`.

## Запреты

- Нельзя использовать Tailwind arbitrary values (`bg-[#abc123]`) — только токены.
- Нельзя добавлять цвет/радиус/тень мимо `docs/DESIGN_SYSTEM.md`.
- Нельзя ставить `any`, `// @ts-ignore` без комментария-обоснования.

## TODO

- SVG-версии логотипа: `logo-full.svg`, `logo-mark.svg`, `logo-mono-dark.svg`, `logo-mono-light.svg` (задача дизайнера).
- Тёмная тема — отдельный трек, не F0.2.
- Компоненты следующих треков: `ListingCard`, `PriceTag`, `PhotoGallery`, `FilterSidebar`, `SearchBar`, `Stepper`, `EmptyState`, `Skeleton`, `Toast` (см. `docs/DESIGN_SYSTEM.md`).
