// apps/api/src/queue/workers/document-extraction.worker.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { DocumentExtractionWorker } from './document-extraction.worker';
import { ImpactMappingWorker } from './impact-mapping.worker';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { ExtractionService } from '../../documents/extraction/extraction.service';
import { ImpactMapperWorker } from '../../ai/impact-mapper.worker';
import { QueueService } from '../queue.service';
import { randomUUID } from 'crypto';

describe('DocumentExtractionWorker — error recovery', () => {
  let worker: DocumentExtractionWorker;
  let impactWorker: ImpactMappingWorker;
  let prisma: PrismaService;
  let auditService: AuditService;
  let extractionService: ExtractionService;

  const testDocId = randomUUID();
  const testAssessmentId = randomUUID();
  const orgId = randomUUID();

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentExtractionWorker,
        ImpactMappingWorker,
        {
          provide: PrismaService,
          useValue: {
            internalDocument: {
              findUnique: jest.fn().mockResolvedValue({
                id: testDocId,
                extractionStatus: 'pending',
              }),
              update: jest.fn(),
            },
            impactAssessment: {
              findUnique: jest.fn().mockResolvedValue({
                id: testAssessmentId,
                status: 'pending',
              }),
              update: jest.fn(),
            },
            auditLog: {
              findFirst: jest.fn(),
            },
          },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn(),
          },
        },
        {
          provide: ExtractionService,
          useValue: {
            runExtractionJob: jest.fn(),
          },
        },
        {
          provide: ImpactMapperWorker,
          useValue: {
            processImpactMapping: jest.fn(),
          },
        },
        {
          provide: QueueService,
          useValue: {
            registerHandler: jest.fn(),
            getRedisConnectionOptions: jest.fn().mockReturnValue(null),
          },
        },
      ],
    }).compile();

    worker = module.get<DocumentExtractionWorker>(DocumentExtractionWorker);
    impactWorker = module.get<ImpactMappingWorker>(ImpactMappingWorker);
    prisma = module.get<PrismaService>(PrismaService);
    auditService = module.get<AuditService>(AuditService);
    extractionService = module.get<ExtractionService>(ExtractionService);
  });

  const createMockJob = (options: {
    documentId?: string;
    assessmentId?: string;
    attemptsMade: number;
    opts: { attempts: number };
  }) => {
    return {
      id: 'job-id',
      data: {
        documentId: options.documentId,
        assessmentId: options.assessmentId,
        orgId,
      },
      attemptsMade: options.attemptsMade,
      opts: options.opts,
    } as any;
  };

  it('retries up to 4 times before permanent failure', async () => {
    const processStub = jest
      .spyOn(extractionService, 'runExtractionJob')
      .mockRejectedValueOnce(new Error('S3 timeout'));
    const job = createMockJob({
      documentId: testDocId,
      attemptsMade: 1,
      opts: { attempts: 4 },
    });

    await expect(worker.process(job)).rejects.toThrow('S3 timeout');
    expect(processStub).toHaveBeenCalledTimes(1);
  });

  it('marks document as failed after all retries exhausted', async () => {
    const mockBullWorker = { on: jest.fn() };
    worker.attachFailureHandler(mockBullWorker as any);
    const failedHandler = mockBullWorker.on.mock.calls.find(
      (c) => c[0] === 'failed',
    )[1];

    const job = createMockJob({
      documentId: testDocId,
      attemptsMade: 4,
      opts: { attempts: 4 },
    });
    const updateSpy = jest
      .spyOn(prisma.internalDocument, 'update')
      .mockResolvedValue({} as any);

    await failedHandler(job, new Error('permanent failure'));

    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: testDocId },
      data: { extractionStatus: 'failed' },
    });
  });

  it('writes audit log on permanent failure', async () => {
    const mockBullWorker = { on: jest.fn() };
    worker.attachFailureHandler(mockBullWorker as any);
    const failedHandler = mockBullWorker.on.mock.calls.find(
      (c) => c[0] === 'failed',
    )[1];

    const job = createMockJob({
      documentId: testDocId,
      attemptsMade: 4,
      opts: { attempts: 4 },
    });
    const auditSpy = jest
      .spyOn(auditService, 'log')
      .mockResolvedValue({} as any);

    await failedHandler(job, new Error('permanent failure'));

    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'JOB_PERMANENTLY_FAILED',
        entityType: 'document-extraction',
        entityId: 'job-id',
      }),
    );
  });

  it('does NOT mark as failed on intermediate retry (attempt 2 of 4)', async () => {
    const mockBullWorker = { on: jest.fn() };
    worker.attachFailureHandler(mockBullWorker as any);
    const failedHandler = mockBullWorker.on.mock.calls.find(
      (c) => c[0] === 'failed',
    )[1];

    const job = createMockJob({
      documentId: testDocId,
      attemptsMade: 2,
      opts: { attempts: 4 },
    });
    const updateSpy = jest.spyOn(prisma.internalDocument, 'update');
    updateSpy.mockClear();

    await failedHandler(job, new Error('transient error'));

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('impact mapping worker marks assessment as failed on exhaustion', async () => {
    const mockBullWorker = { on: jest.fn() };
    impactWorker.attachFailureHandler(mockBullWorker as any);
    const failedHandler = mockBullWorker.on.mock.calls.find(
      (c) => c[0] === 'failed',
    )[1];

    const job = createMockJob({
      assessmentId: testAssessmentId,
      attemptsMade: 4,
      opts: { attempts: 4 },
    });
    const updateSpy = jest
      .spyOn(prisma.impactAssessment, 'update')
      .mockResolvedValue({} as any);

    await failedHandler(job, new Error('AI timeout'));

    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: testAssessmentId },
      data: { status: 'failed' },
    });
  });
});
