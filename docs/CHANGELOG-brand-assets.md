# CHANGELOG — брендовые логотипы и иконки

Дата: 2026-10-31. Пакет дизайнера: `D:\logo\avto05` (получен 27.09.2026).

## Что сделано

Логотипы и иконки из пакета применены ко всем поверхностям проекта: сайт (Next.js),
PWA-манифест, админка, мобильное приложение (Expo), OG/Twitter-карточка, а также
shared-компонент `@avto05/ui`.

Мастер-файлы лежат в `design/brand/` и не правятся вручную. Все производные
собирает `scripts/generate-brand-assets.mjs`:

```bash
pnpm brand:assets
```

## Карта ассетов

| Куда | Файл | Источник |
| --- | --- | --- |
| web | `public/favicon.ico` | `favicon.ico` |
| web | `public/icons/icon-192.png` | `android-chrome-192x192.png` |
| web | `public/icons/icon-512.png` | `android-chrome-512x512.png` |
| web | `public/icons/apple-touch-icon.png` | `apple-touch-icon.png` |
| web | `public/icons/icon-512-maskable.png` | `maskable-512x512.png` |
| web | `public/icons/icon-192-maskable.png` | `maskable-512x512.png` → 192 |
| web | `public/icons/badge-72.png` | `app_icon_1024.png` → 72 (круглая) |
| web | `public/logo-horizontal.png` | `horizontal_logo.png` |
| web | `public/logo-stacked.png` | `stacked_logo.png` |
| web | `public/logo-white.png` | `monochrome_white.png` |
| web | `public/og-image.png` | `monochrome_white.png` на `#034378`, 1200×630 |
| admin | `src/app/icon.png`, `favicon.ico`, `apple-icon.png` | Next file conventions |
| ui | `assets/logo/logo-horizontal.webp` | `horizontal_logo.png` → 560 px, WebP |
| ui | `assets/logo/logo-mark.png` | `android-chrome-512x512.png` |
| ui | `assets/logo/logo-mono-light.png` / `logo-mono-dark.png` | `monochrome_white.png` (белый / `#0F172A`) |
| mobile | `assets/icon.png` | `app_icon_1024.png` |
| mobile | `assets/adaptive-icon.png` | `maskable-512x512.png` → 1024 |
| mobile | `assets/splash.png` | белый логотип на `#034378`, 1284×2778 |
| mobile | `assets/favicon.png` | `app_icon_1024.png` → 48 |
| mobile | `assets/store/app-store-icon.png`, `google-play-icon.png` | store-иконки |

## Изменённый код

- `apps/web/src/app/layout.tsx` — favicon + PNG-иконки в metadata, apple-touch,
  `themeColor #034378`, OG/Twitter → `/og-image.png` + `summary_large_image`,
  убран ручной дубль `<link rel="apple-touch-icon">`.
- `apps/web/src/app/manifest.ts` — `theme_color #034378`.
- `apps/web/src/app/not-found.tsx` — вертикальный логотип.
- `apps/web/src/app/page.tsx`, `search/page.tsx`, `listing/[shortId]/page.tsx` —
  OG/Twitter-картинки переведены на `/og-image.png` (у объявления без фото —
  брендовая заглушка вместо пустого превью).
- `apps/web/public/sw.js` — `CACHE_VERSION avto05-v2` (старые иконки/PWA-кэш
  инвалидированы).
- удалён `apps/web/src/app/icon.svg` (старый красный «05» перекрывал metadata-иконки).
- `apps/admin/src/app/layout.tsx` — `themeColor #034378`; добавлены
  `icon.png`/`favicon.ico`/`apple-icon.png`, удалён `icon.svg`.
- `packages/ui/src/components/Logo.tsx` — mark и монохромные варианты теперь
  реальные ассеты бренда, а не нарисованный SVG с красным «05»; вариант
  `mono-dark`/`mono-light` реально переключает файл.
- `apps/mobile/app.config.ts` — `backgroundColor #034378` у splash и adaptive icon.
- удалены `apps/web/scripts/generate-pwa-icons.mjs` и
  `apps/mobile/scripts/gen-assets.mjs` (заменены общим
  `scripts/generate-brand-assets.mjs`).

## Деплой

Изменения затрагивают только статику и метаданные web/admin, поэтому релиз — это
пересборка образов `avto05/web` и `avto05/admin` и перезапуск этих сервисов;
api/worker/migrate не менялись. После выката:

```bash
curl -fsSI https://avto05.ru/favicon.ico
curl -fsS https://avto05.ru/manifest.webmanifest
curl -fsS https://avto05.ru/api/v1/health
```

Проверить в браузере: favicon, шапка/подвал (горизонтальный логотип), 404
(вертикальный), установка PWA (иконка на домашнем экране), OG-превью
`/og-image.png`.

## Примечание по цвету

В `design/brand/PACK-README.md` для `theme-color` указан `#034f87`, но фактический
фон иконки — `#034378` (проверено по пикселям всех PNG пакета). В проекте
используется `#034378`, чтобы статус-бар и сплэш совпадали с иконкой.
