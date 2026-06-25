import { Injectable, Logger } from '@nestjs/common';
import { createWorker } from 'tesseract.js';
import { TelemetryService } from '../../common/telemetry.service';

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name);

  constructor(private readonly telemetryService: TelemetryService) {}

  async extractTextFromScannedPdf(
    pdfBuffer: Buffer,
  ): Promise<{ text: string; confidence: number }> {
    this.logger.log(
      'Scanned PDF detected. Initiating optimized OCR conversion pipeline...',
    );

    const startTime = Date.now();

    let pageImages: Uint8Array[];
    try {
      const pdfImgConvert = await import('pdf-img-convert');
      pageImages = await pdfImgConvert.convert(pdfBuffer, {
        width: 1024,
      });
    } catch (err) {
      this.logger.error(
        `Failed to convert PDF pages to images: ${err.message}`,
      );
      throw new Error(`PDF to Image conversion failed: ${err.message}`);
    }

    const totalPages = pageImages.length;
    this.logger.log(
      `Successfully converted PDF. Total pages: ${totalPages}. Initializing single Tesseract worker...`,
    );

    let combinedText = '';
    let totalConfidence = 0;

    const worker = await createWorker('eng');

    for (let i = 0; i < totalPages; i++) {
      const pageBuffer = Buffer.from(pageImages[i]);
      const pageStart = Date.now();

      this.logger.log(
        `Processing page ${i + 1} of ${totalPages} using shared worker...`,
      );

      try {
        const { data } = await worker.recognize(pageBuffer);
        combinedText += `\n--- PAGE ${i + 1} ---\n` + data.text;
        totalConfidence += data.confidence;

        const pageDuration = Date.now() - pageStart;
        this.logger.log(`Page ${i + 1} processed in ${pageDuration}ms`);
      } catch (err) {
        this.logger.error(
          `OCR processing failed for page ${i + 1}: ${err.message}`,
        );
      }
    }

    await worker.terminate();

    const totalDuration = Date.now() - startTime;
    this.telemetryService.recordDuration('ocr', totalDuration);

    const averageConfidence = totalPages > 0 ? totalConfidence / totalPages : 0;

    this.logger.log(
      `[BENCHMARK] OCR Pipeline completed for ${totalPages} pages. Total duration: ${totalDuration}ms. Average confidence: ${averageConfidence.toFixed(2)}%`,
    );

    return {
      text: combinedText,
      confidence: averageConfidence,
    };
  }
}
