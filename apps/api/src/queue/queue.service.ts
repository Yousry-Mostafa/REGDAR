import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
} from '@nestjs/common';
import { Queue, Worker, WorkerOptions } from 'bullmq';
import { Subject } from 'rxjs';
import { TelemetryService } from '../common/telemetry.service';
import Redis from 'ioredis';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  BASE_JOB_OPTIONS,
  BASE_WORKER_OPTIONS as SHARED_WORKER_OPTIONS,
} from './queue.config';

// Base worker config — apply to ALL workers
const buildWorkerOptions = (connectionOptions: any): WorkerOptions => ({
  connection: connectionOptions,
  concurrency: SHARED_WORKER_OPTIONS.concurrency,
  settings: {
    backoffStrategy: (attemptsMade: number) => {
      // Exponential backoff: 5s, 25s, 125s, 625s
      return Math.pow(5, attemptsMade) * 1000;
    },
  },
});

@Injectable()
export class QueueService implements OnModuleInit {
  private readonly logger = new Logger(QueueService.name);

  constructor(
    private readonly telemetryService: TelemetryService,
    private readonly auditService: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  getRedisConnectionOptions() {
    return this.redisClient ? this.redisClient.options : null;
  }

  private redisClient: Redis | null = null;
  private isRedisConnected = false;
  private bullQueue: Queue | null = null;
  private bullWorker: Worker | null = null;
  private dlqQueue: Queue | null = null;
  private queues = new Map<string, Queue>();
  private workers = new Map<string, Worker>();

  private memoryQueue$ = new Subject<{ name: string; data: any }>();
  private jobHandlers = new Map<string, (data: any) => Promise<void>>();

  // In-memory fallback structures
  private memoryDlq: {
    id: string;
    name: string;
    data: any;
    error: string;
    failedAt: Date;
  }[] = [];
  private activeMemoryJobs = 0;

  async onModuleInit() {
    const redisUrl = process.env.REDIS_URL;
    const redisHost = process.env.REDIS_HOST || '127.0.0.1';
    const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);

    this.logger.log('Initializing Queue Service...');

    try {
      const retryStrategy = (times: number) => {
        // In dev: max 3 retries then give up (memory fallback takes over)
        if (times > 3) return null;
        // Exponential backoff: 500ms, 1s, 2s
        return Math.min(500 * Math.pow(2, times - 1), 2000);
      };

      this.redisClient = redisUrl
        ? new Redis(redisUrl, {
            maxRetriesPerRequest: null,
            lazyConnect: true,
            retryStrategy,
          })
        : new Redis({
            host: redisHost,
            port: redisPort,
            maxRetriesPerRequest: null,
            lazyConnect: true,
            retryStrategy,
          });

      this.redisClient.on('error', (err) => {
        this.logger.warn(
          `Redis connection error: ${err.message}. Queue Service running in Memory Fallback mode.`,
        );
        this.isRedisConnected = false;
      });

      this.redisClient.on('connect', () => {
        this.logger.log('Redis connected successfully. BullMQ mode active.');
        this.isRedisConnected = true;
        this.setupBullMQ();
      });

      // Try connection ping
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(() => {
          this.logger.warn(
            'Redis connection timeout. Falling back to Memory Queue.',
          );
          resolve();
        }, 1500);

        this.redisClient!.connect()
          .then(() => this.redisClient!.ping())
          .then(() => {
            clearTimeout(timeout);
            this.isRedisConnected = true;
            this.setupBullMQ();
            resolve();
          })
          .catch(() => {
            clearTimeout(timeout);
            resolve();
          });
      });
    } catch (err) {
      this.logger.warn(
        `Failed to initialize Redis client: ${err.message}. Running in Memory Fallback mode.`,
      );
      this.isRedisConnected = false;
    }

    this.memoryQueue$.subscribe(async (job) => {
      const handler = this.jobHandlers.get(job.name);
      if (handler) {
        let attempts = 0;
        const maxAttempts = 3;
        let success = false;
        let lastError = '';

        while (attempts < maxAttempts && !success) {
          try {
            attempts++;
            this.logger.log(
              `[Memory Worker] Processing job: ${job.name} (attempt ${attempts}/${maxAttempts})`,
            );
            await handler(job.data);
            success = true;
            this.logger.log(`[Memory Worker] Job completed: ${job.name}`);
            this.telemetryService.incrementQueueCompletions();
          } catch (err) {
            lastError = err.message || String(err);
            this.logger.warn(
              `[Memory Worker] Job attempt ${attempts} failed: ${job.name} - ${lastError}`,
            );
            if (attempts < maxAttempts) {
              await new Promise((r) => setTimeout(r, 5000));
            }
          }
        }

        this.activeMemoryJobs = Math.max(0, this.activeMemoryJobs - 1);
        this.telemetryService.recordQueueDepth(this.activeMemoryJobs);

        if (!success) {
          this.logger.error(
            `[Memory Worker] Job ${job.name} exhausted all ${maxAttempts} retries. Routing to Memory DLQ.`,
          );
          this.telemetryService.incrementQueueFailures();
          this.memoryDlq.push({
            id: Math.random().toString(36).substring(7),
            name: job.name,
            data: job.data,
            error: lastError,
            failedAt: new Date(),
          });
        }
      } else {
        this.logger.warn(
          `[Memory Worker] No handler registered for job: ${job.name}`,
        );
        this.activeMemoryJobs = Math.max(0, this.activeMemoryJobs - 1);
        this.telemetryService.recordQueueDepth(this.activeMemoryJobs);
      }
    });
  }

  private setupBullMQ() {
    if (this.queues.size > 0) return;

    const connectionOptions = this.redisClient ? this.redisClient.options : {};

    const queueNames = [
      'document-extraction',
      'impact-mapping',
      'regulation-scraping',
      'email-dispatch',
      'report-generation',
      'regdar-jobs',
    ];

    for (const name of queueNames) {
      const q = new Queue(name, {
        connection: connectionOptions,
        defaultJobOptions: BASE_JOB_OPTIONS,
      });
      this.queues.set(name, q);

      const worker = new Worker(
        name,
        async (job) => {
          this.logger.log(
            `[BullMQ Worker] Processing job: ${job.name} (id: ${job.id})`,
          );
          const handler =
            this.jobHandlers.get(name) || this.jobHandlers.get(job.name);
          if (handler) {
            await handler(job.data);
          } else {
            this.logger.warn(
              `[BullMQ Worker] No handler registered for queue/job: ${name}/${job.name}`,
            );
          }
        },
        buildWorkerOptions(connectionOptions),
      );

      worker.on('completed', async (job) => {
        this.logger.log(
          `[BullMQ Worker] Job completed: ${job.name} (id: ${job.id})`,
        );
        this.telemetryService.incrementQueueCompletions();
        await this.updateQueueDepthMetric();
      });

      worker.on('failed', async (job, err) => {
        this.logger.error(
          `[BullMQ Worker] Job failed: ${job?.name} (id: ${job?.id}) - ${err.message}`,
        );
        this.telemetryService.incrementQueueFailures();
        await this.updateQueueDepthMetric();

        if (job && job.attemptsMade >= (job.opts.attempts || 4)) {
          // Final failure — notify and log
          await this.auditService.log({
            orgId: job.data?.orgId || 'SYSTEM',
            action: 'JOB_PERMANENTLY_FAILED',
            entityType: name,
            entityId: job.id || '',
            metadata: { error: err.message, attempts: job.attemptsMade },
          });

          // Update document/assessment status to 'failed'
          await this.markEntityFailed(name, job.data);

          this.logger.warn(
            `[BullMQ Worker] Job ${job.name} exhausted all retries. Routing to DLQ.`,
          );
          await this.dlqQueue!.add(job.name, {
            originalData: job.data,
            error: err.message,
            failedAt: new Date().toISOString(),
          });
        }
      });

      this.workers.set(name, worker);
    }

    this.bullQueue = this.queues.get('regdar-jobs') || null;
    this.bullWorker = this.workers.get('regdar-jobs') || null;

    this.dlqQueue = new Queue('regdar-dlq', {
      connection: connectionOptions,
    });
  }

  private async updateQueueDepthMetric() {
    if (this.isRedisConnected && this.bullQueue) {
      try {
        const counts = await this.bullQueue.getJobCounts();
        this.telemetryService.recordQueueDepth(counts.waiting + counts.active);
      } catch (err) {
        this.logger.warn(`Failed to update queue depth metric: ${err.message}`);
      }
    }
  }

  registerHandler(jobName: string, handler: (data: any) => Promise<void>) {
    this.jobHandlers.set(jobName, handler);
    this.logger.log(`Registered handler for job: ${jobName}`);
  }

  async addJob(jobName: string, data: any): Promise<void> {
    if (this.isRedisConnected) {
      try {
        const queue = this.queues.get(jobName) || this.bullQueue;
        if (queue) {
          await queue.add(jobName, data);
          this.logger.log(`[BullMQ Queue] Enqueued job: ${jobName}`);
          await this.updateQueueDepthMetric();
          return;
        }
      } catch (err) {
        this.logger.warn(
          `[BullMQ Queue] Enqueued failed: ${err.message}. Redirecting to Memory Queue.`,
        );
      }
    }

    this.logger.log(`[Memory Queue] Enqueued job: ${jobName}`);
    this.activeMemoryJobs++;
    this.telemetryService.recordQueueDepth(this.activeMemoryJobs);

    setTimeout(() => {
      this.memoryQueue$.next({ name: jobName, data });
    }, 100);
  }

  async getDlqJobs() {
    if (this.isRedisConnected && this.dlqQueue) {
      const jobs = await this.dlqQueue.getJobs([
        'waiting',
        'active',
        'delayed',
        'failed',
        'completed',
      ]);
      return jobs.map((j) => ({
        id: j.id,
        name: j.name,
        data: j.data.originalData,
        error: j.data.error,
        failedAt: j.data.failedAt,
      }));
    }
    return this.memoryDlq;
  }

  async replayJob(jobId: string) {
    if (this.isRedisConnected && this.dlqQueue) {
      const job = await this.dlqQueue.getJob(jobId);
      if (!job) {
        throw new NotFoundException('DLQ Job not found');
      }
      await this.addJob(job.name, job.data.originalData);
      await job.remove();
      return { success: true };
    }

    const idx = this.memoryDlq.findIndex((j) => j.id === jobId);
    if (idx === -1) {
      throw new NotFoundException('DLQ Job not found');
    }
    const job = this.memoryDlq[idx];
    await this.addJob(job.name, job.data);
    this.memoryDlq.splice(idx, 1);
    return { success: true };
  }

  async getQueueStats() {
    if (this.isRedisConnected && this.bullQueue) {
      const counts = await this.bullQueue.getJobCounts();
      return {
        mode: 'bullmq',
        isRedisConnected: true,
        waiting: counts.waiting,
        active: counts.active,
        completed: counts.completed,
        failed: counts.failed,
        delayed: counts.delayed,
      };
    }
    return {
      mode: 'memory',
      isRedisConnected: false,
      waiting: 0,
      active: this.activeMemoryJobs,
      completed: 0,
      failed: this.memoryDlq.length,
      delayed: 0,
    };
  }

  private async markEntityFailed(jobName: string, data: any) {
    try {
      if (jobName === 'document-extraction' && data?.documentId) {
        await this.prisma.internalDocument.update({
          where: { id: data.documentId },
          data: { extractionStatus: 'failed' },
        });
      } else if (
        jobName === 'impact-mapping' &&
        data?.documentId &&
        data?.obligationId
      ) {
        const assessment = await this.prisma.impactAssessment.findFirst({
          where: {
            documentId: data.documentId,
            obligationId: data.obligationId,
            orgId: data.orgId,
          },
        });
        if (assessment) {
          await this.prisma.impactAssessment.update({
            where: { id: assessment.id },
            data: { status: 'failed' },
          });
        } else {
          const ob = await this.prisma.obligation.findUnique({
            where: { id: data.obligationId },
          });
          await this.prisma.impactAssessment.create({
            data: {
              orgId: data.orgId,
              documentId: data.documentId,
              obligationId: data.obligationId,
              isAffected: false,
              status: 'failed',
              reason: 'Impact mapping background job failed.',
              regulationId: ob?.regulationId || 'LEGACY_REG',
            },
          });
        }
      }
    } catch (err) {
      this.logger.error(`Failed to mark entity as failed: ${err.message}`);
    }
  }
}
