import { Test, TestingModule } from '@nestjs/testing';
import { AiWorker } from './ai.worker';
import { QueueService } from '../queue/queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { TelemetryService } from '../common/telemetry.service';
import { AuditService } from '../audit/audit.service';
import { ObligationCategory, Severity } from '@prisma/client';
import { EmbeddingService } from './embedding.service';
import { AiRateLimiterService } from './ai-rate-limiter.service';

describe('AiWorker', () => {
  let worker: AiWorker;
  let prisma: PrismaService;

  const mockQueueService = {
    registerHandler: jest.fn(),
    addJob: jest.fn(),
  };

  const mockPrismaService = {
    obligation: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    embedding: {
      create: jest.fn(),
    },
    promptExecution: {
      create: jest.fn(),
    },
    internalDocument: {
      findMany: jest.fn(),
    },
    $executeRaw: jest.fn(),
  };

  const mockGeminiProvider = {
    name: 'gemini',
    extractObligations: jest.fn(),
    generateEmbedding: jest.fn(),
  };

  const mockOpenAIProvider = {
    name: 'openai',
    extractObligations: jest.fn(),
    generateEmbedding: jest.fn(),
  };

  const mockTelemetryService = {
    recordDuration: jest.fn(),
  };

  const mockAuditService = {
    log: jest.fn(),
  };

  const mockEmbeddingService = {
    generateEmbedding: jest.fn(),
    storeEmbedding: jest.fn(),
  };

  const mockAiRateLimiterService = {
    checkAndConsume: jest.fn(() => Promise.resolve()),
  };

  beforeEach(async () => {
    process.env.AI_PROVIDER = 'gemini';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiWorker,
        { provide: QueueService, useValue: mockQueueService },
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: GeminiProvider, useValue: mockGeminiProvider },
        { provide: OpenAIProvider, useValue: mockOpenAIProvider },
        { provide: TelemetryService, useValue: mockTelemetryService },
        { provide: AuditService, useValue: mockAuditService },
        { provide: EmbeddingService, useValue: mockEmbeddingService },
        { provide: AiRateLimiterService, useValue: mockAiRateLimiterService },
      ],
    }).compile();

    worker = module.get<AiWorker>(AiWorker);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(worker).toBeDefined();
  });

  describe('processExtraction', () => {
    const regulationVersionId = 'v-123';
    const rawText =
      'This is a sample regulation text containing data protection rules.';

    it('should extract obligations and store them in the database with vector embeddings', async () => {
      const mockRawObligations = [
        {
          title: 'Mandatory Data Localization',
          description: 'Store database locally.',
          category: ObligationCategory.Data_Protection,
          severity: Severity.CRITICAL,
          articleReference: 'Art. 3',
          confidence: 0.95,
        },
      ];

      mockGeminiProvider.extractObligations.mockResolvedValue(
        mockRawObligations,
      );
      mockPrismaService.obligation.create.mockResolvedValue({ id: 'ob-1' });
      mockGeminiProvider.generateEmbedding.mockResolvedValue([0.1, 0.2]);
      mockPrismaService.internalDocument.findMany.mockResolvedValue([]);
      mockPrismaService.obligation.findMany.mockResolvedValue([]);

      await worker.processExtraction(regulationVersionId, rawText);

      expect(mockGeminiProvider.extractObligations).toHaveBeenCalledWith(
        rawText,
      );
      expect(prisma.obligation.create).toHaveBeenCalledWith({
        data: {
          regulationVersionId,
          title: 'Mandatory Data Localization',
          description: 'Store database locally.',
          category: ObligationCategory.Data_Protection,
          severity: Severity.CRITICAL,
          articleReference: 'Art. 3',
          confidence: 0.95,
        },
      });
      expect(mockEmbeddingService.storeEmbedding).toHaveBeenCalled();
      expect(prisma.promptExecution.create).toHaveBeenCalled();
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'OBLIGATION_EXTRACTION_SUCCESS',
        }),
      );
    });

    it('should fail and log prompt execution error if obligations JSON is invalid according to Zod schema', async () => {
      const mockInvalidObligations = [
        {
          title: '', // should fail min(1) validation
          description: 'Store database locally.',
          category: 'INVALID_CATEGORY', // invalid enum value
          severity: Severity.CRITICAL,
          articleReference: 'Art. 3',
          confidence: 2.0, // should fail max(1)
        },
      ];

      mockGeminiProvider.extractObligations.mockResolvedValue(
        mockInvalidObligations,
      );

      await expect(
        worker.processExtraction(regulationVersionId, rawText),
      ).rejects.toThrow(/AI generated JSON output is invalid/);

      expect(prisma.promptExecution.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            outputValid: false,
          }),
        }),
      );
      expect(prisma.obligation.create).not.toHaveBeenCalled();
    });
  });
});
