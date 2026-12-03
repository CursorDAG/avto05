# MOBILE.md — Avto05.ru мобильные приложения

Цель: нативные ощущения, общая бизнес-логика и UI с web где это разумно, минимум дублирования.

## Стратегия

**Этап 1 (одновременно с MVP web):** PWA + установка из браузера. Большинство пользователей региона уже умеют добавлять PWA на iOS/Android. Это даёт офлайн-кеш, push (Android/desktop), home screen icon без сторов.

**Этап 2 (фаза 3 ROADMAP):** **React Native + Expo** для iOS и Android.

- Преимущества: одна команда, переиспользование Zod-схем и SDK-клиента из монорепы, быстрый старт.
- Недостатки решаются: сложные экраны (камера для VIN/госномера, карта) — нативные модули через Expo Modules.

**Этап 3 (по необходимости):** нативные модули Swift/Kotlin для тяжёлых фич (ML определение модели по фото, AR-измерения, продвинутая работа с камерой). Не делаем превентивно.

## Структура

```
apps/mobile/
  app/                # Expo Router (file-based)
  components/
  features/
    auth/
    listings/
    chat/
    ...
  hooks/
  lib/
  app.config.ts       # Expo config (envs)
  eas.json            # EAS Build profiles
```

Расшариваемые пакеты:

- `packages/validators` — Zod-схемы (та же валидация что на бэке и web)
- `packages/types` — DTO типы из OpenAPI
- `packages/sdk-mobile` — обёртка над fetch (axios/ky), интерсепторы, refresh, оффлайн-очередь
- `packages/analytics` — PostHog SDK обёртка
- общая i18n: `packages/i18n` (переиспользуется web и mobile)

UI-компоненты — **не** расшариваем напрямую (web и native имеют разные примитивы). Расшариваем дизайн-токены через `@avto05/design-tokens` (JSON) и генерим под обе платформы.

## Авторизация

- Авторизация — только email + пароль с ручным вводом (см. `docs/AUTH_AND_VERIFICATION.md`). Никаких Sign in with Google/Apple — **запрещено** на этапе соответствия закону РФ. Apple-ревью: добавить пометку в App Privacy, что login только email; Apple не требует Sign in with Apple, если нет других OAuth-кнопок.
- Верификация телефона — **необязательна**: объявление публикуется и без номера, контакт идёт через чат. Если продавец указал номер — по желанию подтверждает его через WhatsApp (Green API). На Android — попытка авто-открытия WhatsApp deep-link для удобства, авто-вставка кода через clipboard.
- Токены — Keychain (iOS) / EncryptedSharedPreferences (Android), доступ через `expo-secure-store`.
- Биометрия для входа (опц.): Face ID / Touch ID / Android Biometric — обернуть `expo-local-authentication`. Биометрия — только разблокировка локально хранящегося refresh-токена, не замена auth.

## Push-нотификации

- **Expo Notifications** → FCM (Android) и APNS (iOS).
- Server stores `DeviceToken` (см. DATABASE.md).
- Каналы (Android) и категории (iOS):
  - `messages` — новые сообщения в чате
  - `listing-status` — модерация
  - `saved-search` — новые подходящие объявления
  - `marketing` — акции (можно отключить)
- Deep links: `avto05://listing/:shortId`, `avto05://chat/:conversationId`. Universal Links + App Links настроены через `apple-app-site-association` и `assetlinks.json`.

## Карты

- iOS: Apple MapKit (`react-native-maps` с Apple provider).
- Android: Google Maps (тот же RN модуль с Google provider).
- Альтернатива (если нужна единая стилистика и работа без Google Services на HMS-устройствах): Yandex MapKit Mobile SDK через нативный модуль.

## Камера и фото

- `expo-camera` + `expo-image-picker`.
- На стороне клиента: ресайз до 1920px, EXIF-стрип перед загрузкой (экономия трафика).
- Загрузка через тот же pre-signed URL flow, что и web (см. API.md).
- Background upload (большие пачки) — `expo-task-manager`.

## Оффлайн

- Кеш списка избранного и собственных объявлений в SQLite (`expo-sqlite` + Drizzle).
- Очередь отправки сообщений в чате — при потере связи копится локально, отправляется при восстановлении.
- Просмотр последних 50 объявлений из ленты — доступен оффлайн.

## Версионирование

- В каждом запросе заголовок `X-App-Version: 1.4.2` и `X-Platform: ios | android`.
- API проверяет в `min-app-version`. Если ниже — ответ `426 Upgrade Required`, клиент показывает экран блокировки с кнопкой в стор.
- Принудительный апдейт — только при breaking changes API. Soft-update — баннер «Доступна новая версия».

## CI / Build / Distribution

- **EAS Build** для iOS и Android.
- Профили: `development` (dev client), `preview` (TestFlight + internal track), `production`.
- **EAS Update** — OTA-апдейты JS-бандла (без публикации в стор) для багфиксов. Совместимость по `runtimeVersion`.
- Подпись iOS: ApplePushNotificationService + сертификат через App Store Connect API.
- Android: загрузка `.aab` в Play Console.

## App Store / Google Play

Заранее предусмотреть:

- Privacy policy URL (отдельная страница на сайте).
- Возрастной рейтинг 12+.
- Apple: декларация о трекинге (ATT prompt при включении PostHog). Без трекинга по умолчанию.
- Google Play: Data safety form.
- Если есть платные функции — **обязательно** через IAP (Apple/Google) для контента, **разрешено** через внешний браузер для физических товаров. У нас «продвижение объявления» = цифровая услуга → Apple потребует IAP. Решение: на iOS показывать продвижение **только** через IAP, на Android и web — ЮKassa. Архитектурно: `BillingProvider` абстракция с реализациями `YookassaProvider`, `AppleIAPProvider`, `GoogleBillingProvider`.

## Тестирование

- Unit: Jest.
- Component: React Native Testing Library.
- E2E: Maestro (проще Detox, YAML-based).
- Manual smoke: Expo Go preview на каждый PR.

## Дизайн адаптация

- Bottom tabs: Главная / Поиск / + (Разместить) / Чаты / Профиль.
- Жесты: свайп назад, pull-to-refresh, свайп для удаления из списка.
- Native модалки и bottom sheets (`@gorhom/bottom-sheet`).
- Системные шрифты на каждой платформе (San Francisco / Roboto). Inter — только если брендированный экран требует.
- Поддержка тёмной темы — заложить токены, реализовать в фазе после MVP.

## Безопасность мобилки

- Pinned root CA для prod API (через `react-native-ssl-pinning` или nativly).
- Запрет скриншотов на экране ввода пароля (Android `FLAG_SECURE`).
- Jailbreak/root детект — мягкий warning, не блок (часть аудитории на root-устройствах).
- Все логи без PII, отправка в Sentry с фильтрами.
