# Avto05.ru — ONNX-модели для photo-blur воркера

Здесь лежат pre-trained ONNX-модели для трека **O4/T4** (авто-blur номеров и лиц на фото объявлений).

## Файлы

| Файл | Задача | Архитектура | Размер | SHA-256 | Лицензия |
|------|--------|-------------|--------|---------|----------|
| `plate-detector.onnx` | Детекция автомобильных номеров | YOLOS-small (DETR transformer) | 117 MB | `bfe7c23754d2b594c6cf162c9136f06620e5a8dd3e35c8e36d42daa0f3ce6b64` | **Apache-2.0** |
| `face-detector.onnx` | Детекция лиц | SCRFD-500m (insightface) | 2.2 MB | `72ce8732254ed6678d78e8a8c4b8bf2d4258128afe714edec877eaa90f7b7958` | **MIT** |

Обе лицензии permissive — совместимы с коммерческим использованием, модификацией, sublicensing. AGPL-путь (Ultralytics YOLOv8) сознательно отброшен — см. `.orchestrator/questions/T4-o4-models.md` и `.orchestrator/answers/T4-o4-models.md`.

## Источники (HuggingFace permalinks на конкретный commit)

### `plate-detector.onnx`

- **Репозиторий:** [`onnx-community/yolos-small-finetuned-license-plate-detection-ONNX`](https://huggingface.co/onnx-community/yolos-small-finetuned-license-plate-detection-ONNX)
- **Commit:** `52df1a4ef5e4ac49f7f0c4e4bb061228ebe87159`
- **Файл:** `onnx/model.onnx`
- **Upstream PyTorch:** [`nickmuchi/yolos-small-finetuned-license-plate-detection`](https://huggingface.co/nickmuchi/yolos-small-finetuned-license-plate-detection) — fine-tune базовой модели [`hustvl/yolos-small`](https://huggingface.co/hustvl/yolos-small) (Apache-2.0).
- **Лицензия:** Apache-2.0 (наследуется от `hustvl/yolos-small`, см. [LICENSE](https://huggingface.co/hustvl/yolos-small/blob/main/LICENSE)). ONNX-версия от `onnx-community` — производная, лицензия upstream сохраняется.

### `face-detector.onnx`

- **Зеркало ONNX:** [`RuteNL/SCRFD-face-detection-ONNX`](https://huggingface.co/RuteNL/SCRFD-face-detection-ONNX) — Apache-2.0.
- **Commit:** `3d9a1b3bc9f8a50635817929118fb9184f5bc30b`
- **Файл:** `500m.onnx` → переименован в `face-detector.onnx`
- **Upstream:** [`deepinsight/insightface`](https://github.com/deepinsight/insightface) → SCRFD-500m (детектор без keypoints). Сам insightface опубликован под [MIT](https://github.com/deepinsight/insightface/blob/master/LICENSE). Используемое зеркало декларирует Apache-2.0 — обе лицензии permissive, при нестандартной трактовке применяется upstream MIT.

## Восстановление моделей

```bash
set -eu
mkdir -p apps/worker/models
cd apps/worker/models

# plate-detector (YOLOS, Apache-2.0)
curl -L -o plate-detector.onnx \
  "https://huggingface.co/onnx-community/yolos-small-finetuned-license-plate-detection-ONNX/resolve/52df1a4ef5e4ac49f7f0c4e4bb061228ebe87159/onnx/model.onnx"

# face-detector (SCRFD-500m, MIT upstream / Apache-2.0 mirror)
curl -L -o face-detector.onnx \
  "https://huggingface.co/RuteNL/SCRFD-face-detection-ONNX/resolve/3d9a1b3bc9f8a50635817929118fb9184f5bc30b/500m.onnx"

# Валидация чек-сумм
echo "bfe7c23754d2b594c6cf162c9136f06620e5a8dd3e35c8e36d42daa0f3ce6b64  plate-detector.onnx" | sha256sum -c -
echo "72ce8732254ed6678d78e8a8c4b8bf2d4258128afe714edec877eaa90f7b7958  face-detector.onnx"  | sha256sum -c -
```

## Требования к формату

Воркер (`apps/worker/src/blur/models.ts`) диспатчит обработку по `modelType`:

| modelType | Input shape | Normalization | Output | Где используется |
|-----------|-------------|---------------|--------|------------------|
| `yolos` | `[1, 3, 512, 864]` | ImageNet mean/std | `logits[1, N, C+1]` + `pred_boxes[1, N, 4]` (cx,cy,w,h, normalized) | `plate-detector.onnx` |
| `scrfd` | `[1, 3, 640, 640]` | `(px - 127.5) / 128` | 3 × `{score_S[1, K, 1], bbox_S[1, K, 4]}`, strides 8/16/32, 2 anchors/cell | `face-detector.onnx` |
| `yolov8` | `[1, 3, 640, 640]` | `/ 255` | `[1, C, N]` cx,cy,w,h,score[,classes...] | legacy (AGPL-weights, не используется) |

Если модель имеет другой формат — адаптируй один из `runYolov8` / `runYolos` / `runScrfd` в `models.ts` или добавь новый `modelType`.

## Stub-режим

Если файла `plate-detector.onnx` / `face-detector.onnx` нет **или** `onnxruntime-node` не подтянут — `loadBlurDetectors()` возвращает bundle `{ stub: true }` и воркер логирует `blur skipped: model not found`. Job завершается `status: 'skipped'`, `ListingPhoto.blurredAt` остаётся `null`, ретраев нет. Это валидный dev-режим.

## Docker

Модели **не коммитятся в git** (см. `.gitignore`). `apps/worker/Dockerfile` скачивает их на этапе build по тем же URL + валидирует SHA-256 — см. секцию `RUN curl` в Dockerfile.

## Замечания по качеству

- **YOLOS** тренирован на датасете из преимущественно европейских/латинских номеров. Для RU-номеров (05-RUS, 26-RUS и т.д.) качество приемлемое, но не идеальное. Fine-tune на собственном датасете — задача будущего трека **P** (custom models).
- **SCRFD-500m** — компактная версия без keypoint head'а. Для blur достаточно bbox'а, keypoints не нужны. Если понадобится более точная детекция (например, для авто-определения «человек позирует около машины») — сменить на `SCRFD-2.5g` (~10 MB) или `SCRFD-10g` (~17 MB), оба доступны в том же RuteNL-зеркале.

## Контекст

Техническое решение зафиксировано в:

- `.orchestrator/questions/T4-o4-models.md` — исходные альтернативы с лицензионным анализом.
- `.orchestrator/answers/T4-o4-models.md` — выбор опции A (SCRFD + YOLOS permissive).
- `.orchestrator/reports/T4-o4-models.md` — результат имплементации.
- `docs/POST_RELEASE_FEATURES.md` раздел «O4-blur — продакшен-модели для blur» — статус «активировано».
