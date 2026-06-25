import { Test, TestingModule } from '@nestjs/testing';
import { QueueService } from './queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TelemetryService } from '../common/telemetry.service';

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => {
    return {
      on: jest.fn().mockImplementation((event: string, callback: any) => {
        if (event === 'error') {
          // Schedule immediate error event to trigger fallback
          setTimeout(() => callback(new Error('Redis connection failed')), 0);
        }
      }),
      options: {},
    };
  });
});

describe('QueueService', () => {
  let service: QueueService;

  const mockPrisma = {
    internalDocument: {
      update: jest.fn(),
    },
    impactAssessment: {
      findFirst: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    obligation: {
      findUnique: jest.fn(),
    },
  };

  const mockAudit = {
    log: jest.fn(),
  };

  const mockTelemetry = {
    recordQueueDepth: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QueueService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        { provide: TelemetryService, useValue: mockTelemetry },
      ],
    }).compile();

    service = module.get<QueueService>(QueueService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should initialize in memory fallback mode and register handlers', async () => {
    await service.onModuleInit();
    const stats = await service.getQueueStats();

    expect(stats.mode).toBe('memory');
    expect(stats.isRedisConnected).toBe(false);
  });

  it('should support registering handlers and adding jobs in memory', async () => {
    await service.onModuleInit();

    const handlerSpy = jest.fn();
    service.registerHandler('test-job', handlerSpy);

    const promise = new Promise<void>((resolve) => {
      service['memoryQueue$'].subscribe(async (job) => {
        if (job.name === 'test-job') {
          const handler = service['jobHandlers'].get(job.name);
          if (handler) {
            await handler(job.data);
          }
          resolve();
        }
      });
    });

    await service.addJob('test-job', { foo: 'bar' });
    await promise;

    expect(handlerSpy).toHaveBeenCalledWith({ foo: 'bar' });
  });

  it('should return empty DLQ array initially in memory mode', async () => {
    const dlq = await service.getDlqJobs();
    expect(dlq).toEqual([]);
  });

  it('should handle replaying memory DLQ job and removing it', async () => {
    await service.onModuleInit();
    service['memoryDlq'] = [
      {
        id: 'job-1',
        name: 'test-job',
        data: { data: 'test' },
        error: 'failed',
        failedAt: new Date(),
      },
    ];

    const statsBefore = await service.getQueueStats();
    expect(statsBefore.failed).toBe(1);

    const result = await service.replayJob('job-1');
    expect(result.success).toBe(true);

    const statsAfter = await service.getQueueStats();
    expect(statsAfter.failed).toBe(0);
  });

  it('should throw NotFoundException if replaying nonexistent DLQ job in memory mode', async () => {
    await expect(service.replayJob('nonexistent-id')).rejects.toThrow();
  });

  it('should return null connection options when disconnected', () => {
    const opts = service.getRedisConnectionOptions();
    expect(opts).toBeNull();
  });
});
