import { Injectable, OnModuleInit } from '@nestjs/common';
import { BaseWorker } from '../base.worker';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { ExtractionService } from '../../documents/extraction/extraction.service';
import { QueueService } from '../queue.service';
import { Worker, Job } from 'bullmq';

@Injectable()
export class DocumentExtractionWorker
  extends BaseWorker
  implements OnModuleInit
{
  protected workerName = 'document-extraction';
  private worker: Worker;

  constructor(
    private readonly prisma: PrismaService,
    private readonly extractionService: ExtractionService,
    private readonly queueService: QueueService,
    protected readonly auditService: AuditService,
  ) {
    super();
  }

  onModuleInit() {
    this.queueService.registerHandler(this.workerName, async (data) => {
      await this.process({ data } as any);
    });

    const connectionOptions = this.queueService.getRedisConnectionOptions();
    if (connectionOptions) {
      this.worker = new Worker(
        this.workerName,
        async (job) => {
          await this.process(job);
        },
        {
          connection: connectionOptions,
          concurrency: 3,
        },
      );
      this.attachFailureHandler(this.worker);
    }
  }

  async process(job: Job) {
    const { documentId, orgId, s3Key, mimeType } = job.data;
    await this.extractionService.runExtractionJob(
      documentId,
      orgId,
      s3Key,
      mimeType,
    );
  }

  protected async markEntityFailed(jobData: { documentId: string }) {
    await this.prisma.internalDocument.update({
      where: { id: jobData.documentId },
      data: { extractionStatus: 'failed' },
    });
  }
}
