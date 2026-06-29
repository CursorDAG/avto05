import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

export interface OcrEngineRecognizeResult {
  text: string;
  confidence: number;
}

export interface OcrEngine {
  recognize(image: Buffer): Promise<OcrEngineRecognizeResult>;
  shutdown(): Promise<void>;
}

export const OCR_ENGINE = Symbol.for('avto05.vin-ocr.engine');

// Tesseract запускается лениво (пакет тянет wasm + traineddata ~ 12MB).
// Один worker на процесс; запросы сериализуются через promise-цепочку,
// потому что tesseract.js worker не реентерабельный. Это приемлемо для
// бесплатной фичи под Throttle 30 rpm.
@Injectable()
export class TesseractOcrEngine implements OcrEngine, OnModuleDestroy {
  private readonly logger = new Logger(TesseractOcrEngine.name);
  private workerPromise: Promise<TesseractWorkerLike> | undefined;
  private queue: Promise<void> = Promise.resolve();
  private readonly lang: string;

  constructor(@Inject(ENV) env: AppEnv) {
    this.lang = env.VIN_OCR_LANG;
  }

  async recognize(image: Buffer): Promise<OcrEngineRecognizeResult> {
    const worker = await this.getWorker();
    const next = this.queue.then(async () => {
      const { data } = await worker.recognize(image);
      return { text: data.text, confidence: (data.confidence ?? 0) / 100 };
    });
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async onModuleDestroy(): Promise<void> {
    await this.shutdown();
  }

  async shutdown(): Promise<void> {
    if (!this.workerPromise) return;
    try {
      const worker = await this.workerPromise;
      await worker.terminate();
    } catch (err) {
      this.logger.warn(`tesseract terminate: ${(err as Error).message}`);
    } finally {
      this.workerPromise = undefined;
    }
  }

  private async getWorker(): Promise<TesseractWorkerLike> {
    if (!this.workerPromise) {
      this.workerPromise = this.initWorker();
    }
    try {
      return await this.workerPromise;
    } catch (err) {
      this.workerPromise = undefined;
      throw err;
    }
  }

  private async initWorker(): Promise<TesseractWorkerLike> {
    const tesseract = await import('tesseract.js');
    const worker = (await tesseract.createWorker(this.lang, 1, {
      logger: () => undefined,
    })) as unknown as TesseractWorkerLike;
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789ABCDEFGHJKLMNPRSTUVWXYZ',
      tessedit_pageseg_mode: '11',
    });
    this.logger.log(`tesseract worker ready (lang=${this.lang})`);
    return worker;
  }
}

interface TesseractWorkerLike {
  recognize(image: Buffer): Promise<{ data: { text: string; confidence?: number } }>;
  setParameters(params: Record<string, string>): Promise<unknown>;
  terminate(): Promise<unknown>;
}
