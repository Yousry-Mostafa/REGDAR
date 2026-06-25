// apps/api/src/queue/base.worker.ts
import { Worker, Job } from 'bullmq';

export abstract class BaseWorker {
  protected abstract workerName: string;
  protected abstract auditService: { log: (params: any) => Promise<void> };
  protected abstract markEntityFailed(jobData: any): Promise<void>;

  attachFailureHandler(worker: Worker): void {
    worker.on('failed', async (job: Job | undefined, error: Error) => {
      if (!job) return;

      const isPermamentFailure = job.attemptsMade >= (job.opts.attempts ?? 4);

      if (isPermamentFailure) {
        await this.auditService.log({
          action: 'JOB_PERMANENTLY_FAILED',
          entityType: this.workerName,
          entityId: job.id,
          metadata: {
            error: error.message,
            stack: error.stack?.slice(0, 500),
            attempts: job.attemptsMade,
            jobData: job.data,
          },
        });

        await this.markEntityFailed(job.data).catch((e) =>
          console.error(`[${this.workerName}] markEntityFailed error:`, e),
        );
      }
    });

    worker.on('error', (error: Error) => {
      console.error(
        `[${this.workerName}] Worker connection error:`,
        error.message,
      );
    });
  }
}
