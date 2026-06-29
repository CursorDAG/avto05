import { Module } from '@nestjs/common';

import { ConfigModule } from '../../config/config.module.js';

import { OCR_ENGINE, TesseractOcrEngine } from './ocr-engine.js';
import { VinOcrController } from './vin-ocr.controller.js';
import { VinOcrService } from './vin-ocr.service.js';

@Module({
  imports: [ConfigModule],
  controllers: [VinOcrController],
  providers: [
    { provide: OCR_ENGINE, useClass: TesseractOcrEngine },
    VinOcrService,
  ],
  exports: [VinOcrService],
})
export class VinOcrModule {}
