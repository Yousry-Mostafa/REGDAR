import { Injectable, OnModuleInit } from '@nestjs/common';
import { BaseWorker } from '../base.worker';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { ImpactMapperWorker } from '../../ai/impact-mapper.worker';
import { QueueService } from '../queue.service';
import { Worker, Job } from 'bullmq';

@Injectable()
export class ImpactMappingWorker extends BaseWorker implements OnModuleInit {
  protected workerName = 'impact-mapping';
  private worker: Worker;

  constructor(
    private readonly prisma: PrismaService,
    private readonly impactMapper: ImpactMapperWorker,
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
    const { documentId, orgId, obligationId } = job.data;
    await this.impactMapper.processImpactMapping(
      documentId,
      orgId,
      obligationId,
    );
  }

  protected async markEntityFailed(jobData: {
    assessmentId?: string;
    documentId?: string;
    obligationId?: string;
    orgId?: string;
  }) {
    if (jobData.assessmentId) {
      await this.prisma.impactAssessment.update({
        where: { id: jobData.assessmentId },
        data: { status: 'failed' },
      });
      return;
    }

    // If assessmentId is not direct, look up by doc/obligation/org composite
    if (jobData.documentId && jobData.obligationId && jobData.orgId) {
      const assessment = await this.prisma.impactAssessment.findFirst({
        where: {
          documentId: jobData.documentId,
          obligationId: jobData.obligationId,
          orgId: jobData.orgId,
        },
      });
      if (assessment) {
        await this.prisma.impactAssessment.update({
          where: { id: assessment.id },
          data: { status: 'failed' },
        });
      }
    }
  }
}
