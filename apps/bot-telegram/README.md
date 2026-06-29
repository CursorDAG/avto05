# @avto05/bot-telegram

Telegram-бот для Avto05.ru.

## Что делает

- Принимает `/start <CODE>` — server-to-server вызов в API `/v1/auth/telegram/finish`
  привязывает chatId к аккаунту юзера и включает Telegram-канал уведомлений.
- Команды `/help`, `/stop` — справка и инструкция по отписке.

Сами уведомления отправляются worker'ом (`apps/worker`, очередь
`notifications.telegram`) напрямую через Telegram Bot API. Этот процесс отвечает
только за входящие сообщения.

## ENV

- `TELEGRAM_BOT_TOKEN` — токен бота от @BotFather. Без него процесс выходит no-op.
- `TELEGRAM_API_BASE_URL` — base URL API (по умолчанию `http://localhost:4000/v1`).
- `TELEGRAM_BOT_BACKEND_SECRET` — shared secret для `/v1/auth/telegram/finish`.

## Запуск

```bash
pnpm --filter @avto05/bot-telegram dev
```
