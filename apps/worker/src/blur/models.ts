// [track-O4] Lazy-loader ONNX-сессий для детекции номеров и лиц.
//
// Поддерживаются три архитектуры:
//   - 'yolos'   — DETR-like transformer, выход (logits, pred_boxes). Используется
//                 для plate-detector (onnx-community/yolos-small-finetuned-license-
//                 plate-detection-ONNX, Apache-2.0, производная от hustvl/yolos-small).
//   - 'scrfd'   — anchor-based SSD с 3 feature-pyramid уровнями stride 8/16/32.
//                 Используется для face-detector (deepinsight/insightface SCRFD-500m,
//                 MIT; ONNX-зеркало RuteNL/SCRFD-face-detection-ONNX).
//   - 'yolov8'  — оставлен для обратной совместимости (если пользователь положит
//                 YOLOv8-ONNX под старым именем). В production-конфиге по умолчанию
//                 не используется из-за AGPL-лицензии Ultralytics.
//
// onnxruntime-node + сами .onnx — опциональны. Если их нет, loadBlurDetectors()
// возвращает stub-bundle, воркер работает в no-op режиме (blurredAt = null,
// job completes без ошибки). См. apps/worker/models/README.md.

import { access, constants } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

export type DetectionKind = 'plate' | 'face';

export type ModelType = 'yolov8' | 'yolos' | 'scrfd';

export interface Detection {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  kind: DetectionKind;
}

export interface BlurDetector {
  kind: DetectionKind;
  detect(image: Buffer, width: number, height: number): Promise<Detection[]>;
}

interface OrtTensor {
  data: Float32Array;
  dims: number[];
}
interface OrtTensorCtor {
  new (type: 'float32', data: Float32Array, dims: number[]): unknown;
}
interface OrtInferenceSessionCtor {
  create(path: string): Promise<OrtInferenceSession>;
}
interface OrtInferenceSession {
  readonly inputNames: string[];
  readonly outputNames: string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
}
interface OrtModule {
  InferenceSession: OrtInferenceSessionCtor;
  Tensor: OrtTensorCtor;
}

const YOLO_INPUT_SIZE = 640;
const SCRFD_INPUT_SIZE = 640;
const YOLOS_INPUT_H = 512;
const YOLOS_INPUT_W = 864;

const SCORE_THRESHOLD_YOLO = 0.35;
const SCORE_THRESHOLD_YOLOS = 0.5;
const SCORE_THRESHOLD_SCRFD = 0.4;
const IOU_THRESHOLD = 0.45;

const SCRFD_STRIDES = [8, 16, 32] as const;
const SCRFD_NUM_ANCHORS = 2;

const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

const MODELS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'models');

export interface DetectorConfig {
  kind: DetectionKind;
  modelType: ModelType;
  /** Путь до .onnx. По умолчанию формируется по kind (`plate-detector.onnx` / `face-detector.onnx`). */
  path?: string;
  /** Override через env/CLI. Если задан — используется как есть. */
  pathOverride?: string;
}

function defaultFileName(kind: DetectionKind): string {
  return kind === 'plate' ? 'plate-detector.onnx' : 'face-detector.onnx';
}

function resolveConfigPath(config: DetectorConfig, modelsDir: string): string {
  return config.pathOverride ?? config.path ?? join(modelsDir, defaultFileName(config.kind));
}

const DEFAULT_CONFIGS: DetectorConfig[] = [
  { kind: 'plate', modelType: 'yolos' },
  { kind: 'face', modelType: 'scrfd' },
];

async function loadOnnxRuntime(): Promise<OrtModule | null> {
  try {
    const moduleName = 'onnxruntime-node';
    const mod = (await import(/* @vite-ignore */ moduleName)) as OrtModule;
    return mod;
  } catch {
    return null;
  }
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export interface LoadDetectorsOptions {
  loadRuntime?: () => Promise<OrtModule | null>;
  modelsDir?: string;
  configs?: DetectorConfig[];
}

export interface DetectorsBundle {
  detectors: BlurDetector[];
  stub: boolean;
  reason?: string;
}

export async function loadBlurDetectors(
  options: LoadDetectorsOptions = {},
): Promise<DetectorsBundle> {
  const ort = await (options.loadRuntime ?? loadOnnxRuntime)();
  if (!ort) {
    return { detectors: [], stub: true, reason: 'onnxruntime-node not installed' };
  }

  const modelsDir = options.modelsDir ?? MODELS_DIR;
  const configs = options.configs ?? DEFAULT_CONFIGS;

  const detectors: BlurDetector[] = [];
  const missing: string[] = [];
  for (const cfg of configs) {
    const path = resolveConfigPath(cfg, modelsDir);
    if (!(await fileExists(path))) {
      missing.push(`${cfg.kind} (${path})`);
      continue;
    }
    detectors.push(await createDetector(ort, { ...cfg, path }, path));
  }

  if (detectors.length === 0) {
    return {
      detectors: [],
      stub: true,
      reason: `model files missing: ${missing.join(', ')}`,
    };
  }
  return {
    detectors,
    stub: false,
    reason: missing.length > 0 ? `partial: missing ${missing.join(', ')}` : undefined,
  };
}

async function createDetector(
  ort: OrtModule,
  config: DetectorConfig,
  modelPath: string,
): Promise<BlurDetector> {
  const session = await ort.InferenceSession.create(modelPath);
  const inputName = session.inputNames[0] ?? defaultInputName(config.modelType);
  const outputNames = session.outputNames;

  return {
    kind: config.kind,
    async detect(image, origW, origH) {
      switch (config.modelType) {
        case 'yolov8':
          return runYolov8(ort, session, inputName, outputNames, image, origW, origH, config.kind);
        case 'yolos':
          return runYolos(ort, session, inputName, outputNames, image, origW, origH, config.kind);
        case 'scrfd':
          return runScrfd(ort, session, inputName, outputNames, image, origW, origH, config.kind);
      }
    },
  };
}

function defaultInputName(modelType: ModelType): string {
  switch (modelType) {
    case 'yolov8':
      return 'images';
    case 'yolos':
      return 'pixel_values';
    case 'scrfd':
      return 'input.1';
  }
}

// ────────────────────────────────────────────────────────────────────────────
// YOLOv8 (legacy path, оставлен для совместимости со старыми AGPL-весами)
// ────────────────────────────────────────────────────────────────────────────

async function runYolov8(
  ort: OrtModule,
  session: OrtInferenceSession,
  inputName: string,
  outputNames: string[],
  image: Buffer,
  origW: number,
  origH: number,
  kind: DetectionKind,
): Promise<Detection[]> {
  const pre = await letterboxFloat32(image, YOLO_INPUT_SIZE, /*rescale0to1*/ true);
  const input = new ort.Tensor('float32', pre.tensor, [1, 3, YOLO_INPUT_SIZE, YOLO_INPUT_SIZE]);
  const outputs = await session.run({ [inputName]: input });
  const out = outputs[outputNames[0] ?? 'output0'];
  if (!out) return [];
  const boxes = decodeYolov8(out.data, out.dims, kind);
  const unscaled = boxes.map((b) =>
    unletterbox(b, pre.scale, pre.padX, pre.padY, origW, origH, kind),
  );
  return nonMaxSuppression(unscaled, IOU_THRESHOLD);
}

// ────────────────────────────────────────────────────────────────────────────
// YOLOS (plate detection, онxx-community/yolos-small-finetuned-license-plate-
// detection-ONNX, Apache-2.0). Вход [1,3,512,864]; выход logits[1,100,C+1] +
// pred_boxes[1,100,4] (cx,cy,w,h нормированные к размеру padded-входа).
// Class index 1 = "license-plates"; последний индекс = no-object.
// ────────────────────────────────────────────────────────────────────────────

async function runYolos(
  ort: OrtModule,
  session: OrtInferenceSession,
  inputName: string,
  outputNames: string[],
  image: Buffer,
  origW: number,
  origH: number,
  kind: DetectionKind,
): Promise<Detection[]> {
  const pre = await yolosPreprocess(image);
  const input = new ort.Tensor('float32', pre.tensor, [1, 3, YOLOS_INPUT_H, YOLOS_INPUT_W]);
  const outputs = await session.run({ [inputName]: input });

  const logitsName = outputNames.find((n) => n.includes('logit')) ?? 'logits';
  const boxesName = outputNames.find((n) => n.includes('box')) ?? 'pred_boxes';
  const logits = outputs[logitsName];
  const boxes = outputs[boxesName];
  if (!logits || !boxes) return [];

  const detections: Detection[] = [];
  const queries = logits.dims[1] ?? 0;
  const classesWithNoObj = logits.dims[2] ?? 0;
  if (queries === 0 || classesWithNoObj < 2) return [];

  for (let q = 0; q < queries; q += 1) {
    const logitRow = logits.data.subarray(q * classesWithNoObj, (q + 1) * classesWithNoObj);
    const probs = softmax(logitRow);
    // Последний индекс = no-object, игнорируем. Берём argmax среди реальных классов.
    let bestClass = -1;
    let bestProb = 0;
    for (let c = 0; c < classesWithNoObj - 1; c += 1) {
      if (probs[c]! > bestProb) {
        bestProb = probs[c]!;
        bestClass = c;
      }
    }
    if (bestClass < 0 || bestProb < SCORE_THRESHOLD_YOLOS) continue;

    // Класс 0 на этой модели — лейбл "name" (тренировочный артефакт), реальный
    // номер — класс 1. На других YOLOS-финетюнах маппинг может отличаться,
    // поэтому не фильтруем по конкретному id — просто берём лучший non-no-object.
    const bx = boxes.data[q * 4 + 0]!;
    const by = boxes.data[q * 4 + 1]!;
    const bw = boxes.data[q * 4 + 2]!;
    const bh = boxes.data[q * 4 + 3]!;

    // pred_boxes в normalized (cx,cy,w,h) относительно padded входа (512x864).
    const padCx = bx * YOLOS_INPUT_W;
    const padCy = by * YOLOS_INPUT_H;
    const padW = bw * YOLOS_INPUT_W;
    const padH = bh * YOLOS_INPUT_H;

    // Убираем padding (в YOLOS preprocess картинка вписана в top-left без offset).
    const x1 = padCx - padW / 2;
    const y1 = padCy - padH / 2;
    const x2 = padCx + padW / 2;
    const y2 = padCy + padH / 2;

    // Мапим padded-координаты → original через scale.
    const ox1 = Math.max(0, Math.round(x1 / pre.scale));
    const oy1 = Math.max(0, Math.round(y1 / pre.scale));
    const ox2 = Math.min(origW, Math.round(x2 / pre.scale));
    const oy2 = Math.min(origH, Math.round(y2 / pre.scale));
    if (ox2 <= ox1 || oy2 <= oy1) continue;

    detections.push({
      x: ox1,
      y: oy1,
      w: ox2 - ox1,
      h: oy2 - oy1,
      score: bestProb,
      kind,
    });
  }

  return nonMaxSuppression(detections, IOU_THRESHOLD);
}

// ────────────────────────────────────────────────────────────────────────────
// SCRFD (face detection, insightface MIT). Вход [1,3,640,640] с нормировкой
// (px - 127.5) / 128. Выход — 3 пары {score_S[1,N,1], bbox_S[1,N,4]} для
// stride S ∈ {8,16,32}. bbox в формате (dl,dt,dr,db) в единицах stride, от
// центра anchor. 2 anchor'а на клетку сетки.
// ────────────────────────────────────────────────────────────────────────────

async function runScrfd(
  ort: OrtModule,
  session: OrtInferenceSession,
  inputName: string,
  outputNames: string[],
  image: Buffer,
  origW: number,
  origH: number,
  kind: DetectionKind,
): Promise<Detection[]> {
  const pre = await letterboxFloat32(image, SCRFD_INPUT_SIZE, /*rescale0to1*/ false, {
    mean: 127.5,
    std: 128,
  });
  const input = new ort.Tensor('float32', pre.tensor, [1, 3, SCRFD_INPUT_SIZE, SCRFD_INPUT_SIZE]);
  const outputs = await session.run({ [inputName]: input });

  const rawBoxes: Detection[] = [];
  for (const stride of SCRFD_STRIDES) {
    const scoreTensor = pickTensor(outputs, outputNames, `score_${stride}`);
    const bboxTensor = pickTensor(outputs, outputNames, `bbox_${stride}`);
    if (!scoreTensor || !bboxTensor) continue;

    const gridSize = SCRFD_INPUT_SIZE / stride;
    for (let idx = 0; idx < scoreTensor.data.length; idx += 1) {
      const score = scoreTensor.data[idx]!;
      if (score < SCORE_THRESHOLD_SCRFD) continue;

      const cellIdx = Math.floor(idx / SCRFD_NUM_ANCHORS);
      const gx = cellIdx % gridSize;
      const gy = Math.floor(cellIdx / gridSize);
      const cx = gx * stride;
      const cy = gy * stride;

      const l = bboxTensor.data[idx * 4 + 0]! * stride;
      const t = bboxTensor.data[idx * 4 + 1]! * stride;
      const r = bboxTensor.data[idx * 4 + 2]! * stride;
      const b = bboxTensor.data[idx * 4 + 3]! * stride;

      const padX1 = cx - l;
      const padY1 = cy - t;
      const padX2 = cx + r;
      const padY2 = cy + b;

      // unletterbox
      const ox1 = Math.max(0, Math.round((padX1 - pre.padX) / pre.scale));
      const oy1 = Math.max(0, Math.round((padY1 - pre.padY) / pre.scale));
      const ox2 = Math.min(origW, Math.round((padX2 - pre.padX) / pre.scale));
      const oy2 = Math.min(origH, Math.round((padY2 - pre.padY) / pre.scale));
      if (ox2 <= ox1 || oy2 <= oy1) continue;

      rawBoxes.push({
        x: ox1,
        y: oy1,
        w: ox2 - ox1,
        h: oy2 - oy1,
        score,
        kind,
      });
    }
  }

  return nonMaxSuppression(rawBoxes, IOU_THRESHOLD);
}

function pickTensor(
  outputs: Record<string, OrtTensor>,
  names: string[],
  preferred: string,
): OrtTensor | undefined {
  if (outputs[preferred]) return outputs[preferred];
  const match = names.find((n) => n.endsWith(preferred) || n.includes(preferred));
  return match ? outputs[match] : undefined;
}

// ────────────────────────────────────────────────────────────────────────────
// Preprocessing helpers
// ────────────────────────────────────────────────────────────────────────────

interface LetterboxResult {
  tensor: Float32Array;
  scale: number;
  padX: number;
  padY: number;
}

/**
 * YOLOv8 / SCRFD letterbox: вписать в квадрат с серым (114,114,114) padding,
 * затем нормализовать. При `rescale0to1=true` делим /255 (YOLOv8). Иначе
 * применяем (px - mean) / std (по умолчанию 127.5/128 как в SCRFD).
 */
async function letterboxFloat32(
  image: Buffer,
  size: number,
  rescale0to1: boolean,
  norm?: { mean: number; std: number },
): Promise<LetterboxResult> {
  const meta = await sharp(image).metadata();
  const ow = meta.width ?? 0;
  const oh = meta.height ?? 0;
  if (ow === 0 || oh === 0) {
    throw new Error('blur: cannot read image dimensions for letterbox');
  }
  const scale = Math.min(size / ow, size / oh);
  const nw = Math.round(ow * scale);
  const nh = Math.round(oh * scale);
  const padX = Math.floor((size - nw) / 2);
  const padY = Math.floor((size - nh) / 2);

  const raw = await sharp(image)
    .resize(nw, nh, { fit: 'fill' })
    .extend({
      top: padY,
      bottom: size - nh - padY,
      left: padX,
      right: size - nw - padX,
      background: { r: 114, g: 114, b: 114 },
    })
    .removeAlpha()
    .raw()
    .toBuffer();

  const mean = norm?.mean ?? 0;
  const std = norm?.std ?? 1;
  const tensor = new Float32Array(3 * size * size);
  const plane = size * size;
  for (let i = 0, j = 0; i < raw.length; i += 3, j += 1) {
    const r = raw[i]!;
    const g = raw[i + 1]!;
    const b = raw[i + 2]!;
    if (rescale0to1) {
      tensor[j] = r / 255;
      tensor[j + plane] = g / 255;
      tensor[j + 2 * plane] = b / 255;
    } else {
      tensor[j] = (r - mean) / std;
      tensor[j + plane] = (g - mean) / std;
      tensor[j + 2 * plane] = (b - mean) / std;
    }
  }
  return { tensor, scale, padX, padY };
}

interface YolosPreResult {
  tensor: Float32Array;
  scale: number;
  paddedW: number;
  paddedH: number;
}

/**
 * YOLOS preprocessing: resize по правилу HuggingFace YolosFeatureExtractor
 * (shortest_edge=512, longest_edge=864), затем pad нулями до (512, 864) в
 * top-left. Нормализация — ImageNet mean/std.
 */
async function yolosPreprocess(image: Buffer): Promise<YolosPreResult> {
  const meta = await sharp(image).metadata();
  const ow = meta.width ?? 0;
  const oh = meta.height ?? 0;
  if (ow === 0 || oh === 0) {
    throw new Error('blur: cannot read image dimensions for yolos preprocess');
  }

  // HF YolosFeatureExtractor: shortest_edge=512, longest_edge=864.
  // Масштабируем так, чтобы короткая сторона = 512, но длинная не превышала 864.
  let scale = YOLOS_INPUT_H / Math.min(ow, oh);
  const longSide = Math.max(ow, oh) * scale;
  if (longSide > YOLOS_INPUT_W) {
    scale = YOLOS_INPUT_W / Math.max(ow, oh);
  }
  const nw = Math.min(Math.round(ow * scale), YOLOS_INPUT_W);
  const nh = Math.min(Math.round(oh * scale), YOLOS_INPUT_H);

  const raw = await sharp(image)
    .resize(nw, nh, { fit: 'fill' })
    .extend({
      top: 0,
      bottom: YOLOS_INPUT_H - nh,
      left: 0,
      right: YOLOS_INPUT_W - nw,
      background: { r: 0, g: 0, b: 0 },
    })
    .removeAlpha()
    .raw()
    .toBuffer();

  const plane = YOLOS_INPUT_H * YOLOS_INPUT_W;
  const tensor = new Float32Array(3 * plane);
  const meanR = IMAGENET_MEAN[0]!;
  const meanG = IMAGENET_MEAN[1]!;
  const meanB = IMAGENET_MEAN[2]!;
  const stdR = IMAGENET_STD[0]!;
  const stdG = IMAGENET_STD[1]!;
  const stdB = IMAGENET_STD[2]!;

  for (let i = 0, j = 0; i < raw.length; i += 3, j += 1) {
    tensor[j] = (raw[i]! / 255 - meanR) / stdR;
    tensor[j + plane] = (raw[i + 1]! / 255 - meanG) / stdG;
    tensor[j + 2 * plane] = (raw[i + 2]! / 255 - meanB) / stdB;
  }

  return { tensor, scale, paddedW: YOLOS_INPUT_W, paddedH: YOLOS_INPUT_H };
}

// ────────────────────────────────────────────────────────────────────────────
// Decoding helpers
// ────────────────────────────────────────────────────────────────────────────

interface RawBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
  score: number;
  kind: DetectionKind;
}

function decodeYolov8(data: Float32Array, dims: number[], kind: DetectionKind): RawBox[] {
  if (dims.length !== 3) return [];
  let channels = dims[1]!;
  let anchors = dims[2]!;
  let transpose = false;
  if (channels > anchors) {
    [channels, anchors] = [anchors, channels];
    transpose = true;
  }
  const get = (c: number, n: number): number =>
    transpose ? (data[n * channels + c] ?? 0) : (data[c * anchors + n] ?? 0);

  const boxes: RawBox[] = [];
  for (let n = 0; n < anchors; n += 1) {
    const cx = get(0, n);
    const cy = get(1, n);
    const w = get(2, n);
    const h = get(3, n);
    let score = get(4, n);
    if (channels > 5) {
      let best = 0;
      for (let c = 5; c < channels; c += 1) {
        const v = get(c, n);
        if (v > best) best = v;
      }
      score = score * best;
    }
    if (score < SCORE_THRESHOLD_YOLO) continue;
    boxes.push({ cx, cy, w, h, score, kind });
  }
  return boxes;
}

function softmax(row: Float32Array): number[] {
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < row.length; i += 1) if (row[i]! > max) max = row[i]!;
  let sum = 0;
  const out = new Array<number>(row.length);
  for (let i = 0; i < row.length; i += 1) {
    const v = Math.exp(row[i]! - max);
    out[i] = v;
    sum += v;
  }
  for (let i = 0; i < row.length; i += 1) out[i] = out[i]! / sum;
  return out;
}

function unletterbox(
  b: RawBox,
  scale: number,
  padX: number,
  padY: number,
  origW: number,
  origH: number,
  kind: DetectionKind,
): Detection {
  const cx = (b.cx - padX) / scale;
  const cy = (b.cy - padY) / scale;
  const w = b.w / scale;
  const h = b.h / scale;
  const x = Math.max(0, Math.round(cx - w / 2));
  const y = Math.max(0, Math.round(cy - h / 2));
  const right = Math.min(origW, Math.round(cx + w / 2));
  const bottom = Math.min(origH, Math.round(cy + h / 2));
  return {
    x,
    y,
    w: Math.max(0, right - x),
    h: Math.max(0, bottom - y),
    score: b.score,
    kind,
  };
}

function iou(a: Detection, b: Detection): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function nonMaxSuppression(boxes: Detection[], threshold: number): Detection[] {
  const sorted = [...boxes].sort((a, b) => b.score - a.score);
  const kept: Detection[] = [];
  for (const box of sorted) {
    if (box.w <= 0 || box.h <= 0) continue;
    if (kept.every((k) => iou(k, box) < threshold)) kept.push(box);
  }
  return kept;
}
