import { Test, TestingModule } from '@nestjs/testing';
import { VectorService } from './ai/vector.service';
import { TelemetryService } from './common/telemetry.service';
import { AuditService } from './audit/audit.service';
import { ScraperService } from './regulations/scraper.service';
import { PrismaService } from './prisma/prisma.service';

import { GeminiProvider } from './ai/providers/gemini.provider';
import { OpenAIProvider } from './ai/providers/openai.provider';
import { EmbeddingService } from './ai/embedding.service';

describe('Compliance Core Services', () => {
  let vectorService: VectorService;
  let telemetryService: TelemetryService;
  let auditService: AuditService;
  let scraperService: ScraperService;
  let prisma: PrismaService;

  const mockPrisma = {
    $queryRaw: jest.fn(),
    auditLog: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
    },
  };

  const mockGemini = {
    name: 'gemini',
    generateEmbedding: jest.fn(),
  };

  const mockOpenAI = {
    name: 'openai',
    generateEmbedding: jest.fn(),
  };

  const mockEmbeddingService = {
    generateEmbedding: jest.fn(),
    storeEmbedding: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VectorService,
        TelemetryService,
        AuditService,
        ScraperService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: GeminiProvider, useValue: mockGemini },
        { provide: OpenAIProvider, useValue: mockOpenAI },
        { provide: EmbeddingService, useValue: mockEmbeddingService },
      ],
    }).compile();

    vectorService = module.get<VectorService>(VectorService);
    telemetryService = module.get<TelemetryService>(TelemetryService);
    auditService = module.get<AuditService>(AuditService);
    scraperService = module.get<ScraperService>(ScraperService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('VectorService', () => {
    it('should generate embeddings via active provider', async () => {
      mockEmbeddingService.generateEmbedding.mockResolvedValue([0.1, 0.2, 0.3]);
      const result = await vectorService.generateEmbedding('hello');
      expect(result).toEqual([0.1, 0.2, 0.3]);
    });

    it('should query similarity using raw SQL', async () => {
      const mockMatches = [{ entityId: 'doc-1', similarity: 0.8 }];
      (prisma as any).$queryRawUnsafe = jest
        .fn()
        .mockResolvedValue(mockMatches);

      const result = await vectorService.findSimilarEntities(
        [0.1, 0.2],
        'Document',
        5,
      );

      expect(prisma.$queryRawUnsafe).toHaveBeenCalled();
      expect(result).toEqual(mockMatches);
    });
  });

  describe('TelemetryService', () => {
    it('should record durations and increment counters without throwing errors', () => {
      // Direct method calls to TelemetryService
      telemetryService.recordDuration('ocr', 120);
      telemetryService.recordDuration('scraper', 240);
      telemetryService.recordDuration('ai_analysis', 350);
      telemetryService.recordDuration('obligation_extraction', 420);
      telemetryService.recordDuration('impact_mapping', 500);

      telemetryService.recordAiUsage(100, 0.05);
      telemetryService.incrementScraperFailures();

      // Telemetry metrics endpoint format check
      const metrics = telemetryService.getMetricsResponse();
      expect(metrics).toContain('ai_token_usage_total');
      expect(metrics).toContain('ai_cost_estimate_usd');
      expect(metrics).toContain('scraper_failures_total');
    });
  });

  describe('AuditService', () => {
    it('should chain hashes together and create an audit log', async () => {
      // Mock previous log
      mockPrisma.auditLog.findFirst.mockResolvedValue({
        id: 'log-prev',
        hash: 'hash-previous-1234567890',
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'log-new' });

      await auditService.log({
        orgId: 'org-1',
        userId: 'user-1',
        action: 'DOCUMENT_UPLOADED',
        entityType: 'Document',
        entityId: 'doc-1',
        metadata: { name: 'policy.pdf' },
        ipAddress: '127.0.0.1',
      });

      expect(prisma.auditLog.findFirst).toHaveBeenCalled();
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            orgId: 'org-1',
            userId: 'user-1',
            action: 'DOCUMENT_UPLOADED',
            previousHash: 'hash-previous-1234567890',
            ipAddress: '127.0.0.1',
          }),
        }),
      );
    });

    it('should handle genesis audit log where no previous log exists', async () => {
      mockPrisma.auditLog.findFirst.mockResolvedValue(null);
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'log-genesis' });

      await auditService.log({
        orgId: 'org-1',
        action: 'SYSTEM_INIT',
      });

      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            previousHash: 'GENESIS',
          }),
        }),
      );
    });

    it('should verify health of a correct hash chain', async () => {
      const logs = [
        {
          id: 'log-1',
          createdAt: new Date('2026-06-22T12:00:00.000Z'),
          action: 'ACTION_1',
          entityId: 'e-1',
          metadata: { key: 'val' },
          previousHash: 'GENESIS',
          hash: '84b288f105d44bae37aa5842d8d6760cbdb344024948738472f31ccf510edeaa',
        },
      ];
      mockPrisma.auditLog.findMany.mockResolvedValue(logs);

      const result = await auditService.verifyChain('org-1');
      expect(result.isHealthy).toBe(true);
      expect(result.totalVerified).toBe(1);
      expect(result.tamperedLogs).toHaveLength(0);
    });

    it('should detect tampered logs when hash or previousHash mismatch', async () => {
      const logs = [
        {
          id: 'log-1',
          createdAt: new Date('2026-06-22T12:00:00.000Z'),
          action: 'ACTION_1',
          entityId: 'e-1',
          metadata: { key: 'val' },
          previousHash: 'GENESIS',
          hash: 'wrong-hash',
        },
      ];
      mockPrisma.auditLog.findMany.mockResolvedValue(logs);

      const result = await auditService.verifyChain('org-1');
      expect(result.isHealthy).toBe(false);
      expect(result.totalVerified).toBe(1);
      expect(result.tamperedLogs).toHaveLength(1);
      expect(result.tamperedLogs[0].reason).toContain('hash mismatch');
    });
  });

  describe('ScraperService', () => {
    it('should fetch and return scraped rules from Federal Register API', async () => {
      const mockRules = {
        results: [
          {
            title: 'Medical Devices rule',
            abstract: 'Details about medical device logs.',
            html_url: 'https://example.gov/rule-1',
            publication_date: '2026-06-22',
          },
        ],
      };

      global.fetch = jest.fn().mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockRules),
        }),
      ) as any;

      const results = await scraperService.scrapeFederalRegister();

      expect(results.length).toBe(1);
      expect(results[0].title).toBe('Medical Devices rule');
      expect(results[0].sourceUrl).toBe('https://example.gov/rule-1');
    });

    it('should fall back to offline cache dataset if Federal Register fetch fails', async () => {
      global.fetch = jest.fn().mockImplementation(() =>
        Promise.resolve({
          ok: false,
          status: 500,
        }),
      ) as any;

      const results = await scraperService.scrapeFederalRegister();
      expect(results.length).toBe(1);
      expect(results[0].title).toContain('Docket No. FDA-2026-N');
    });

    it('should parse EUR-Lex recent RSS items correctly', async () => {
      const mockXml = `
        <rss>
          <channel>
            <item>
              <title>Directive 2026/1</title>
              <link>https://example.eu/directive-1</link>
              <pubDate>Mon, 22 Jun 2026 12:00:00 GMT</pubDate>
              <description>Details about local cloud nodes.</description>
            </item>
          </channel>
        </rss>
      `;

      global.fetch = jest.fn().mockImplementation(() =>
        Promise.resolve({
          ok: true,
          text: () => Promise.resolve(mockXml),
        }),
      ) as any;

      const results = await scraperService.scrapeEurLex();
      expect(results.length).toBe(1);
      expect(results[0].title).toBe('Directive 2026/1');
      expect(results[0].sourceUrl).toBe('https://example.eu/directive-1');
    });

    it('should fall back to offline cache dataset if EUR-Lex fetch fails', async () => {
      global.fetch = jest.fn().mockImplementation(() =>
        Promise.resolve({
          ok: false,
          status: 500,
        }),
      ) as any;

      const results = await scraperService.scrapeEurLex();
      expect(results.length).toBe(1);
      expect(results[0].title).toContain('Directive (EU) 2026/844');
    });
  });
});
