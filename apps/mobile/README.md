# @avto05/mobile

Мобильное приложение Avto05.ru на Expo (React Native). MVP skeleton.

## Требования

- Node.js 20+
- pnpm 9+
- Expo Go на телефоне (App Store / Google Play) **или** Android/iOS симулятор

## Установка

```bash
pnpm install                                      # на корне монорепы
```

## Запуск

```bash
pnpm --filter @avto05/mobile start          # Expo Dev Server, QR для Expo Go
pnpm --filter @avto05/mobile android        # запуск в Android-эмуляторе
pnpm --filter @avto05/mobile ios            # запуск в iOS-симуляторе (только macOS)
```

## ENV

Все переменные доступны клиенту через `expo-constants` → `Constants.expoConfig.extra`.
Использовать префикс `EXPO_PUBLIC_` (Expo автоматически прокидывает их в bundle).

| Переменная               | Назначение                       | По умолчанию                  |
| ------------------------ | -------------------------------- | ----------------------------- |
| `EXPO_PUBLIC_API_BASE_URL` | Базовый URL REST API Avto05.ru | `http://localhost:4000/v1`    |

В `.env.example` корня проекта **не добавляется** (по требованию задачи).
Если нужно поменять URL — экспортируй в shell:

```bash
EXPO_PUBLIC_API_BASE_URL=https://api-dev.avto05.ru/v1 pnpm --filter @avto05/mobile start
```

## Структура

```
apps/mobile/
  app/                       # Expo Router — file-based routing
    _layout.tsx              # root stack + SessionProvider
    (tabs)/
      _layout.tsx            # bottom tabs
      index.tsx              # Главная: список объявлений
      search.tsx             # Поиск (заглушка)
      profile.tsx            # Профиль / логин
    auth/
      login.tsx              # форма логина
    listing/
      [shortId].tsx          # карточка объявления
  lib/
    api.ts                   # apiFetch<T>
    auth.ts                  # access/refresh токены через expo-secure-store
    session.tsx              # SessionProvider + useSession()
    theme.ts                 # дизайн-токены
    api/
      auth.ts                # authApi.login / me / logout
      listings.ts            # listingsApi.list / byShortId
  __tests__/                 # Jest + RNTL
  app.config.ts
  metro.config.js
  babel.config.js
  tsconfig.json
  eslint.config.mjs
```

## Скоуп

- ✅ Главная (список объявлений)
- ✅ Поиск (заглушка «Coming soon»)
- ✅ Профиль / логин по email+паролю
- ✅ Карточка объявления

Out of scope (следующие треки `M2-*`):
EAS Build, push, карты, камера, чаты, создание/редактирование объявлений,
offline-кеш, IAP, Sentry/PostHog, биометрия, deep-link handlers, dark mode.

## Капча

Экраны входа, регистрации и сброса пароля показывают `components/CaptchaSlider.tsx`. Картинку выдаёт `GET /auth/captcha`, положение проверяет `POST /auth/captcha/verify`, в форму уходит одноразовый `captchaToken`. Пропуск гасится первым же запросом, поэтому после ошибки отправки капча загружается заново, а после регистрации вход идёт отдельным шагом.

Сервер больше не принимает `mobile-skip`: старые сборки получат ошибку капчи, нужна новая сборка приложения.

## Тесты

```bash
pnpm --filter @avto05/mobile test
pnpm --filter @avto05/mobile typecheck
pnpm --filter @avto05/mobile lint
```

## Ассеты

`assets/icon.png`, `assets/adaptive-icon.png`, `assets/splash.png`,
`assets/favicon.png`, `assets/store/*` генерируются из мастер-файлов
`design/brand/` общим скриптом монорепы (см. `design/brand/README.md`).
Перегенерировать из корня:

```bash
pnpm brand:assets
```

```bash
node scripts/generate-brand-assets.mjs
```

Иконка приложения — официальная из пакета дизайнера (`#034378`, гора + «05»),
adaptive-icon собран из maskable-версии со знаком в безопасной зоне, сплэш —
белый логотип на бренд-синем.

## Сборка через EAS

Используется [EAS Build](https://docs.expo.dev/build/introduction/) — профили
описаны в `eas.json` (`development`, `preview`, `production`).

### Что нужно установить разработчику

```bash
npm install -g eas-cli
eas login
eas whoami                    # проверь, что логин прошёл
```

### Команды

```bash
# dev client — для локальной разработки с нативными модулями
eas build --profile development --platform android
eas build --profile development --platform ios

# preview — internal distribution (TestFlight / Firebase App Distribution)
eas build --profile preview --platform ios
eas build --profile preview --platform android

# production — App Store / Google Play
eas build --profile production --platform all
```

### Переменные окружения для сборки

Секреты прокидываются через `eas secret:create` (не через `.env`):

| Переменная                 | Назначение                              |
| -------------------------- | --------------------------------------- |
| `EXPO_PUBLIC_API_BASE_URL` | Базовый URL REST API (задан в eas.json) |
| `SENTRY_DSN_MOBILE`        | DSN Sentry React Native (опц.)          |

```bash
eas secret:create --scope project --name SENTRY_DSN_MOBILE --value "https://..."
```

### Что потребуется от владельца проекта

- **Apple Developer Program** — $99/год. Нужен для iOS-сборок, TestFlight
  и публикации в App Store. Credentials (Apple ID, App-Specific Password,
  сертификаты) EAS берёт через `eas credentials`.
- **Google Play Console** — единоразово $25. Нужен service-account JSON
  для `eas submit --platform android`.
- **Expo аккаунт** (бесплатный) — для самих билдов.

### Первая сборка

1. `pnpm install` на корне монорепы.
2. `eas login`.
3. `eas build:configure` — сгенерирует `expo.owner` и `extra.eas.projectId`
   в `app.config.ts` (их надо закоммитить).
4. `eas secret:create --scope project --name SENTRY_DSN_MOBILE --value "..."` (опц.).
5. `eas build --profile preview --platform ios` — получишь ссылку на `.ipa`.

### OTA-апдейты

JS-бандл можно катить без публикации в сторы:

```bash
eas update --branch preview --message "fix crash on chat open"
```

Совместимость контролируется через `runtimeVersion` (пока не задан —
добавится при первом `eas build:configure`).

