import { Test, TestingModule } from '@nestjs/testing';
import { RegulationsService } from './regulations/regulations.service';
import { AssessmentsService } from './assessments/assessments.service';
import { ImpactMapperWorker } from './ai/impact-mapper.worker';
import { AiService } from './ai/ai.service';
import { GeminiProvider } from './ai/providers/gemini.provider';
import { OpenAIProvider } from './ai/providers/openai.provider';
import { VectorService } from './ai/vector.service';
import { PrismaService } from './prisma/prisma.service';
import { QueueService } from './queue/queue.service';
import { EmailService } from './email/email.service';
import { UsageService } from './common/usage.service';
import { TelemetryService } from './common/telemetry.service';
import { AuditService } from './audit/audit.service';
import { ScraperService } from './regulations/scraper.service';
import { NormalizationService } from './regulations/normalization.service';
import { ScraperRegistry } from './regulations/scrapers/scraper.registry';
import { ObligationExtractor } from './regulations/obligation-extractor.service';
import { EmbeddingService } from './ai/embedding.service';
import { AiRateLimiterService } from './ai/ai-rate-limiter.service';
import { NotificationsService } from './notifications/notifications.service';
import { NotFoundException } from '@nestjs/common';
import { Severity } from '@prisma/client';

describe('Compliance Engine Workflows', () => {
  let regulationsService: RegulationsService;
  let assessmentsService: AssessmentsService;
  let impactMapper: ImpactMapperWorker;
  let prisma: PrismaService;

  const mockPrisma = {
    regulationSource: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    regulationVersion: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    regulationChange: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    regulation: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    obligation: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
    },
    internalDocument: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    embedding: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    impactAssessment: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    $queryRawUnsafe: jest.fn(),
  };

  const mockQueue = {
    addJob: jest.fn(),
    registerHandler: jest.fn(),
  };

  const mockEmail = {
    sendEmail: jest.fn(),
  };

  const mockUsage = {
    recordMetric: jest.fn(),
  };

  const mockTelemetry = {
    recordDuration: jest.fn(),
    recordAiUsage: jest.fn(),
    incrementScraperFailures: jest.fn(),
  };

  const mockAudit = {
    log: jest.fn(),
  };

  const mockScraper = {
    scrapeFederalRegister: jest.fn(),
    scrapeEurLex: jest.fn(),
  };

  const mockNormalizer = {
    normalizeAndStore: jest.fn(),
  };

  const mockVectorService = {
    generateEmbedding: jest.fn(),
    findSimilarEntities: jest.fn(),
  };

  const mockGeminiProvider = {
    name: 'gemini',
    generateEmbedding: jest.fn(),
    extractObligations: jest.fn(),
    assessImpact: jest.fn(),
  };

  const mockOpenAIProvider = {
    name: 'openai',
    generateEmbedding: jest.fn(),
    extractObligations: jest.fn(),
    assessImpact: jest.fn(),
  };

  const mockScraperRegistry = {
    getAllScrapers: jest.fn(() => []),
    getScrapers: jest.fn(() => []),
  };

  const mockObligationExtractor = {
    extract: jest.fn(),
  };

  const mockEmbeddingService = {
    generateEmbedding: jest.fn(),
    storeEmbedding: jest.fn(),
  };

  const mockAiRateLimiterService = {
    checkAndConsume: jest.fn(() => Promise.resolve()),
  };

  const mockNotifications = {
    createNotification: jest.fn(() => Promise.resolve({})),
  };

  beforeEach(async () => {
    process.env.SIMILARITY_THRESHOLD = '0.65';
    process.env.HIGH_CONFIDENCE_THRESHOLD = '0.85';
    process.env.AUTO_REVIEW_THRESHOLD = '0.90';
    process.env.AI_PROVIDER = 'gemini';
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RegulationsService,
        AssessmentsService,
        ImpactMapperWorker,
        AiService,
        { provide: GeminiProvider, useValue: mockGeminiProvider },
        { provide: OpenAIProvider, useValue: mockOpenAIProvider },
        { provide: VectorService, useValue: mockVectorService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: QueueService, useValue: mockQueue },
        { provide: EmailService, useValue: mockEmail },
        { provide: UsageService, useValue: mockUsage },
        { provide: TelemetryService, useValue: mockTelemetry },
        { provide: AuditService, useValue: mockAudit },
        { provide: ScraperService, useValue: mockScraper },
        { provide: NormalizationService, useValue: mockNormalizer },
        { provide: ScraperRegistry, useValue: mockScraperRegistry },
        { provide: ObligationExtractor, useValue: mockObligationExtractor },
        { provide: EmbeddingService, useValue: mockEmbeddingService },
        { provide: AiRateLimiterService, useValue: mockAiRateLimiterService },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    regulationsService = module.get<RegulationsService>(RegulationsService);
    assessmentsService = module.get<AssessmentsService>(AssessmentsService);
    impactMapper = module.get<ImpactMapperWorker>(ImpactMapperWorker);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('RegulationsService', () => {
    it('should query / create source and queue scraping job', async () => {
      mockPrisma.regulationSource.findFirst.mockResolvedValue({
        id: 'src-1',
        name: 'US Federal',
      });
      await regulationsService.triggerScrape('https://ex.gov/1', 'US');
      expect(prisma.regulationSource.findFirst).toHaveBeenCalled();
      expect(mockQueue.addJob).toHaveBeenCalledWith('regulation-scraping', {
        sourceId: 'src-1',
      });
    });

    it('should trigger scrape and create/update source version structures', async () => {
      const mockScraped = [
        {
          title: 'Rule 100',
          contentText: 'Obligation detail.',
          sourceUrl: 'https://ex.gov/1',
          publishedAt: new Date(),
          jurisdiction: 'EG',
        },
      ];
      const mockScraperInstance = {
        scrape: jest.fn().mockResolvedValue(mockScraped),
      };
      mockScraperRegistry.getAllScrapers.mockReturnValue([
        { jurisdiction: 'EG', scraper: mockScraperInstance },
      ]);

      mockPrisma.regulation.upsert.mockResolvedValue({
        id: 'reg-1',
        title: 'Rule 100',
      });
      mockPrisma.obligation.count.mockResolvedValue(0);
      mockObligationExtractor.extract.mockResolvedValue([
        {
          title: 'Obligation 1',
          description: 'Ob desc',
          category: 'Security',
          severity: 'HIGH',
          articleReference: 'Art 1',
          confidence: 0.95,
        },
      ]);
      mockPrisma.obligation.create.mockResolvedValue({ id: 'ob-1' });
      mockOpenAIProvider.generateEmbedding.mockResolvedValue([0.1, 0.2]);

      await regulationsService.runScrapingJob();

      expect(mockScraperInstance.scrape).toHaveBeenCalled();
      expect(mockPrisma.regulation.upsert).toHaveBeenCalled();
      expect(mockObligationExtractor.extract).toHaveBeenCalled();
      expect(mockPrisma.obligation.create).toHaveBeenCalled();
      expect(mockEmbeddingService.storeEmbedding).toHaveBeenCalled();
    });

    it('should trigger scrape-all and queue scraping loops for all active sources', async () => {
      mockPrisma.regulationSource.findMany.mockResolvedValue([
        { id: 'src-1', url: 'https://ex.gov/1', jurisdiction: 'US' },
      ]);

      await regulationsService.triggerAllSources();

      expect(mockQueue.addJob).toHaveBeenCalledWith(
        'regulation-scraping',
        expect.any(Object),
      );
    });

    it('should query lists of regulations, sources, changes, and obligations correctly', async () => {
      mockPrisma.regulationVersion.findMany.mockResolvedValue([]);
      mockPrisma.regulationSource.findMany.mockResolvedValue([]);
      mockPrisma.regulationChange.findMany.mockResolvedValue([]);
      mockPrisma.obligation.findMany.mockResolvedValue([]);

      await regulationsService.listRegulations('US');
      await regulationsService.listSources();
      await regulationsService.listChanges();
      await regulationsService.listObligations('Security');

      expect(prisma.regulationVersion.findMany).toHaveBeenCalled();
      expect(prisma.regulationSource.findMany).toHaveBeenCalled();
      expect(prisma.regulationChange.findMany).toHaveBeenCalled();
      expect(prisma.obligation.findMany).toHaveBeenCalled();
    });
  });

  describe('AssessmentsService', () => {
    it('should list assessments with pagination metadata', async () => {
      mockPrisma.impactAssessment.findMany.mockResolvedValue([]);
      mockPrisma.impactAssessment.count.mockResolvedValue(0);

      const result = await assessmentsService.listAssessments({
        orgId: 'org-1',
        page: 1,
        limit: 10,
      });

      expect(result).toHaveProperty('items');
      expect(result).toHaveProperty('total');
    });

    it('should throw NotFoundException if assessment is missing during retrieval', async () => {
      mockPrisma.impactAssessment.findFirst.mockResolvedValue(null);

      await expect(
        assessmentsService.getAssessment('org-1', 'assess-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should approve status transitions and create chained logs', async () => {
      const mockAssess = {
        id: 'assess-1',
        status: 'PENDING_REVIEW',
        orgId: 'org-1',
      };
      mockPrisma.impactAssessment.findFirst.mockResolvedValue(mockAssess);
      mockPrisma.impactAssessment.update.mockResolvedValue({
        ...mockAssess,
        status: 'approved',
      });

      const result = await assessmentsService.approve({
        orgId: 'org-1',
        userId: 'user-1',
        id: 'assess-1',
        reviewNotes: 'Verified compliant.',
        ipAddress: '127.0.0.1',
      });

      expect(result.status).toBe('approved');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'IMPACT_ASSESSMENT_APPROVED',
        }),
      );
    });

    it('should reject status transitions and create chained logs', async () => {
      const mockAssess = {
        id: 'assess-1',
        status: 'PENDING_REVIEW',
        orgId: 'org-1',
      };
      mockPrisma.impactAssessment.findFirst.mockResolvedValue(mockAssess);
      mockPrisma.impactAssessment.update.mockResolvedValue({
        ...mockAssess,
        status: 'rejected',
      });

      const result = await assessmentsService.reject({
        orgId: 'org-1',
        userId: 'user-1',
        id: 'assess-1',
        reviewNotes: 'Incorrect match.',
        ipAddress: '127.0.0.1',
      });

      expect(result.status).toBe('rejected');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'IMPACT_ASSESSMENT_REJECTED',
        }),
      );
    });
  });

  describe('ImpactMapperWorker', () => {
    it('should filter out mismatched Stage 1 keywords', async () => {
      mockPrisma.internalDocument.findUnique.mockResolvedValue({
        id: 'doc-1',
        contentText: 'Standard corporate guidelines.',
      });
      mockPrisma.obligation.findUnique.mockResolvedValue({
        id: 'ob-1',
        title: 'Billing rules',
        description: 'Internal billing details.',
      });

      await impactMapper.processImpactMapping('doc-1', 'org-1', 'ob-1');

      // Stage 2 and Stage 3 should be skipped
      expect(prisma.embedding.findFirst).not.toHaveBeenCalled();
    });

    it('should check Stage 2 vector similarity and trigger Stage 3 LLM reasoning if matched', async () => {
      mockPrisma.internalDocument.findUnique.mockResolvedValue({
        id: 'doc-1',
        name: 'Internal document',
        contentText: 'Sovereignty data privacy rule guidelines.',
      });
      mockPrisma.obligation.findUnique.mockResolvedValue({
        id: 'ob-1',
        title: 'Sovereignty Obligation',
        description: 'Obligations concerning local data server sovereignty.',
        severity: Severity.CRITICAL,
        articleReference: 'Art. 4',
      });

      // Mock embeddings (1536 float elements)
      const mockVector = new Array(1536).fill(0.1);
      mockPrisma.embedding.findFirst.mockResolvedValue({ vector: mockVector });

      // Mock LLM Response
      const mockLLMResult = {
        reasoning: 'Direct match on data sovereignty.',
        confidence: 0.95,
        impactLevel: 'CRITICAL',
      };
      mockGeminiProvider.assessImpact.mockResolvedValue(mockLLMResult as any);

      mockPrisma.impactAssessment.findFirst.mockResolvedValue(null);
      mockPrisma.impactAssessment.create.mockResolvedValue({
        id: 'assess-new',
      });

      await impactMapper.processImpactMapping('doc-1', 'org-1', 'ob-1');

      expect(prisma.impactAssessment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'APPROVED', // Since confidence 0.95 >= autoReviewThreshold 0.90
            aiConfidence: 0.95,
          }),
        }),
      );
    });
  });

  describe('AI Providers Config Gating', () => {
    it('should throw an error on methods if API key client is not initialized', async () => {
      const oldGeminiKey = process.env.GEMINI_API_KEY;
      const oldOpenAIKey = process.env.OPENAI_API_KEY;
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENAI_API_KEY;

      try {
        const realGemini = new GeminiProvider(mockTelemetry as any);
        const realOpenAI = new OpenAIProvider(mockTelemetry as any);

        await expect(realOpenAI.generateEmbedding('text')).rejects.toThrow(
          /OPENAI_API_KEY is not configured/,
        );

        await expect(realGemini.extractObligations('text')).rejects.toThrow(
          /GEMINI_API_KEY is not configured/,
        );
        await expect(realOpenAI.extractObligations('text')).rejects.toThrow(
          /OPENAI_API_KEY is not configured/,
        );

        await expect(realGemini.assessImpact('doc', 'ob')).rejects.toThrow(
          /GEMINI_API_KEY is not configured/,
        );
        await expect(realOpenAI.assessImpact('doc', 'ob')).rejects.toThrow(
          /OPENAI_API_KEY is not configured/,
        );
      } finally {
        process.env.GEMINI_API_KEY = oldGeminiKey;
        process.env.OPENAI_API_KEY = oldOpenAIKey;
      }
    });
  });
});
