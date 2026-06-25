import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './documents.controller';
import { S3Service } from './extraction/s3.service';
import { ExtractionService } from './extraction/extraction.service';
import { OcrService } from './extraction/ocr.service';
import { AntivirusService } from './security/antivirus.service';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { DocumentExtractionWorker } from '../queue/workers/document-extraction.worker';

@Module({
  imports: [AuthModule, BillingModule],
  controllers: [DocumentsController],
  providers: [
    DocumentsService,
    S3Service,
    ExtractionService,
    OcrService,
    AntivirusService,
    DocumentExtractionWorker,
  ],
  exports: [
    DocumentsService,
    S3Service,
    ExtractionService,
    OcrService,
    AntivirusService,
  ],
})
export class DocumentsModule {}
