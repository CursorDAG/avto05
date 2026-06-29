# vin-ocr — бесплатный VIN OCR

Распознавание 17-символьного VIN'а с фотографии шильдика (стойка двери,
подкапотный лейбл, приборная панель). Используется для упрощения этапа
размещения объявления и для будущих перенаправлений на отчёт по VIN
(`/vehicle/report/:vin`).

## Endpoint

`POST /v1/vin/recognize` — `multipart/form-data`, единственное поле `image`.

| Поле       | Лимит / правила                                            |
| ---------- | ---------------------------------------------------------- |
| `image`    | `image/jpeg`, `image/png`, `image/webp`, до 10 MiB         |
| Rate limit | 30 запросов / минуту на IP (Throttler)                     |
| Auth       | Public — endpoint открыт без JWT                           |

### Ответ (`200`/`201`)

```json
{
  "candidates": [
    { "vin": "1HGCM82633A004352", "confidence": 0.92, "valid": true }
  ],
  "cached": false
}
```

`valid` — соответствие чек-цифре ISO 3779. Многие европейские/японские
производители не используют чек-цифру; для них `valid=false` сам по себе
не значит, что VIN распознан некорректно — это сигнал, не отказ.

### Ошибки

| Код   | Условие                                            |
| ----- | -------------------------------------------------- |
| `400` | Не multipart / нет поля `image` / пустой файл      |
| `413` | Файл больше 10 MiB                                 |
| `415` | MIME не из списка разрешённых                      |
| `429` | Превышен throttle                                  |

## Pipeline

1. `sha256(image)` → ключ `vin-ocr:<hash>` в Redis. При попадании — cached
   результат, OCR не выполняется (TTL `VIN_OCR_CACHE_TTL_SEC`, по умолчанию
   1 час).
2. `sharp`: auto-rotate (EXIF) → resize до 1600px по большей стороне (но не
   больше 2048×2048 — защита от DoS) → grayscale → normalize → PNG.
3. `tesseract.js` (lang = `VIN_OCR_LANG`, default `eng`) — single shared
   worker на процесс, запросы сериализуются (worker не реентерабельный).
   Параметры: PSM 11 (sparse text), whitelist символов VIN.
4. Текст уппер-кейсится, удаляются не-`[A-Z0-9]`. Подмены `I→1`, `O→0`,
   `Q→0` (типичные OCR-конфузии — буквы, запрещённые в VIN).
5. Скользящим окном 17 символов выцепляются все подстроки, валидные по
   regex `[A-HJ-NPR-Z0-9]{17}`. Для каждой считается ISO 3779 чек-сумма.
6. Сортировка: `valid=true` → выше; внутри одной группы — по `confidence`.

## ENV

| Ключ                    | Default | Назначение                                        |
| ----------------------- | ------- | ------------------------------------------------- |
| `VIN_OCR_LANG`          | `eng`   | Язык tessdata (на VIN'ах достаточно `eng`)        |
| `VIN_OCR_CACHE_TTL_SEC` | `3600`  | TTL Redis-кэша результатов OCR по `sha256(image)` |

`tesseract.js` подтягивает `<lang>.traineddata` из CDN при первом запуске
worker'а и кэширует в `node_modules/.cache/tesseract`. На cold cache первый
запрос может занять 5–10 секунд.

## Тесты

- `__tests__/vin-checksum.spec.ts` — изолированный юнит по ISO 3779
  (включая чек-цифру `X` и подмену цифры).
- `__tests__/vin-ocr.service.spec.ts` — pipeline + кэш Redis, OCR замокан
  через `OcrEngine` интерфейс.
- `__tests__/vin-ocr.controller.spec.ts` — e2e через `fastify.inject`,
  multipart парсер из `@fastify/multipart`, OCR/Redis замокан.

Для ручного прогона полного pipeline (с реальным tesseract) можно
сгенерировать фикстуры:

```bash
pnpm --filter @avto05/api exec tsx \
  src/modules/vin-ocr/__tests__/fixtures/gen-fixtures.ts
```

## Не в скоупе

- Web/Mobile UI (отдельные M-треки).
- Стриминг видео — только photo snapshot.
- Авто-redirect на `/vehicle/report/:vin` после успешного распознавания —
  оставлено для cross-cutting долгов (см. `docs/POST_RELEASE_FEATURES.md`).
