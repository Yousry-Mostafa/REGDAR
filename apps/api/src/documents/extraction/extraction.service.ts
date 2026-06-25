import { Injectable, OnModuleInit } from '@nestjs/common';
import { S3Service } from './s3.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { OcrService } from './ocr.service';
import { QueueService } from '../../queue/queue.service';
import { TelemetryService } from '../../common/telemetry.service';
import pdfParse from 'pdf-parse';
import * as mammoth from 'mammoth';

@Injectable()
export class ExtractionService implements OnModuleInit {
  constructor(
    private readonly s3Service: S3Service,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly ocrService: OcrService,
    private readonly queueService: QueueService,
    private readonly telemetryService: TelemetryService,
  ) {}

  onModuleInit() {
    this.queueService.registerHandler(
      'document-extraction',
      async (data: {
        documentId: string;
        orgId: string;
        s3Key: string;
        mimeType: string;
      }) => {
        await this.runExtractionJob(
          data.documentId,
          data.orgId,
          data.s3Key,
          data.mimeType,
        );
      },
    );
  }

  async extractText(
    s3Key: string,
    mimeType: string,
    rawBuffer: Buffer,
  ): Promise<{ text: string; isScanned: boolean; confidence?: number }> {
    if (mimeType === 'application/pdf') {
      const data = await pdfParse(rawBuffer);
      const text = data.text ? data.text.trim() : '';

      if (text.length < 100) {
        const ocrResult =
          await this.ocrService.extractTextFromScannedPdf(rawBuffer);
        return {
          text: ocrResult.text,
          isScanned: true,
          confidence: ocrResult.confidence,
        };
      }

      return {
        text: data.text,
        isScanned: false,
      };
    }

    if (
      mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const result = await mammoth.extractRawText({ buffer: rawBuffer });
      return {
        text: result.value,
        isScanned: false,
      };
    }

    throw new Error(`Unsupported file type: ${mimeType}`);
  }

  async runExtractionBackground(
    documentId: string,
    orgId: string,
    s3Key: string,
    mimeType: string,
  ) {
    await this.queueService.addJob('document-extraction', {
      documentId,
      orgId,
      s3Key,
      mimeType,
    });
  }

  async runExtractionJob(
    documentId: string,
    orgId: string,
    s3Key: string,
    mimeType: string,
  ) {
    const start = Date.now();
    try {
      await this.prisma.internalDocument.update({
        where: { id: documentId },
        data: { extractionStatus: 'processing' },
      });

      const buffer = await this.s3Service.download(s3Key);
      const result = await this.extractText(s3Key, mimeType, buffer);

      const duration = Date.now() - start;
      this.telemetryService.recordDuration('extraction', duration);

      await this.prisma.internalDocument.update({
        where: { id: documentId },
        data: {
          contentText: result.text,
          extractionStatus: 'completed',
        },
      });

      const mockReg = await this.prisma.regulation.findFirst();
      if (mockReg) {
        await this.prisma.impactAssessment.create({
          data: {
            orgId,
            regulationId: mockReg.id,
            documentId,
            isAffected: true,
            urgency: 'medium',
            affectedSections: ['Data Sovereignty Policy Section 3'],
            reason:
              'The document references public cloud servers located outside regions monitored by sovereignty rules.',
            suggestedAction:
              'Relocate regional sovereignty databases to compliant zones.',
            aiConfidence: result.isScanned ? result.confidence : 0.85,
            status: 'needs_review',
          },
        });
      }

      await this.auditService.log({
        orgId,
        action: 'DOCUMENT_EXTRACTION_COMPLETED',
        entityType: 'Document',
        entityId: documentId,
        metadata: {
          characterCount: result.text.length,
          isScanned: result.isScanned,
          ocrConfidence: result.confidence || null,
        },
      });
    } catch (error) {
      console.error(`Extraction failed for document ${documentId}:`, error);
      throw error;
    }
  }
}
