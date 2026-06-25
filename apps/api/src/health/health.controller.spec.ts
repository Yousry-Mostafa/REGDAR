import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from '../documents/extraction/s3.service';
import { TelemetryService } from '../common/telemetry.service';
import { QueueService } from '../queue/queue.service';
import { OpenAIProvider } from '../ai/providers/openai.provider';

const mockAnthropicCreateMessage = jest.fn();

jest.mock('@anthropic-ai/sdk', () => {
  return jest.fn().mockImplementation(() => {
    return {
      messages: {
        create: mockAnthropicCreateMessage,
      },
    };
  });
});

describe('HealthController', () => {
  let controller: HealthController;

  const mockQueryRaw = jest.fn();
  const mockPrisma = {
    $queryRaw: mockQueryRaw,
  };

  const mockS3Service = {};

  const mockGetMetricsResponse = jest.fn();
  const mockTelemetryService = {
    getMetricsResponse: mockGetMetricsResponse,
  };

  const mockGetQueueStats = jest.fn();
  const mockQueueService = {
    getQueueStats: mockGetQueueStats,
  };

  const mockGenerateEmbedding = jest.fn();
  const mockOpenAIProvider = {
    generateEmbedding: mockGenerateEmbedding,
  };

  beforeEach(async () => {
    process.env.AWS_ACCESS_KEY_ID = 'access-key';
    process.env.AWS_SECRET_ACCESS_KEY = 'secret-key';
    process.env.OPENAI_API_KEY = 'openai-key';
    process.env.ANTHROPIC_API_KEY = 'anthropic-key';

    mockAnthropicCreateMessage.mockResolvedValue({});

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: S3Service, useValue: mockS3Service },
        { provide: TelemetryService, useValue: mockTelemetryService },
        { provide: QueueService, useValue: mockQueueService },
        { provide: OpenAIProvider, useValue: mockOpenAIProvider },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('check', () => {
    it('should return health metrics status OK when database is healthy', async () => {
      mockQueryRaw.mockResolvedValue([1]);

      const result = await controller.check();

      expect(result.status).toBe('OK');
      expect(result.services.database.status).toBe('healthy');
      expect(result.services.storage.status).toBe('healthy');
    });

    it('should return error status when database fails', async () => {
      mockQueryRaw.mockRejectedValue(new Error('Connection error'));

      const result = await controller.check();

      expect(result.status).toBe('ERROR');
      expect(result.services.database.status).toBe('unhealthy');
    });

    it('should report storage as unconfigured if credentials are empty', async () => {
      delete process.env.AWS_ACCESS_KEY_ID;
      mockQueryRaw.mockResolvedValue([1]);

      const result = await controller.check();

      expect(result.services.storage.status).toBe('unconfigured');
    });
  });

  describe('checkDb', () => {
    it('should measure database latency', async () => {
      mockQueryRaw.mockResolvedValue([1]);

      const result = await controller.checkDb();

      expect(result.status).toBe('ok');
      expect(typeof result.latency_ms).toBe('number');
    });

    it('should catch db errors and report degraded status', async () => {
      mockQueryRaw.mockRejectedValue(new Error('Connection reset'));

      const result = await controller.checkDb();

      expect(result.status).toBe('degraded');
      expect(result.error).toBe('Connection reset');
    });
  });

  describe('checkQueue', () => {
    it('should retrieve queue stats and return healthy', async () => {
      const stats = { activeJobs: 5, deadLetterCount: 0 };
      mockGetQueueStats.mockResolvedValue(stats);

      const result = await controller.checkQueue();

      expect(result.status).toBe('healthy');
      expect(result.activeJobs).toBe(5);
    });

    it('should return unhealthy if queue service throws', async () => {
      mockGetQueueStats.mockRejectedValue(new Error('Queue down'));

      const result = await controller.checkQueue();

      expect(result.status).toBe('unhealthy');
      expect(result.error).toBe('Queue down');
    });
  });

  describe('checkAi', () => {
    it('should check openai and anthropic reachable status', async () => {
      mockGenerateEmbedding.mockResolvedValue([0.1, 0.2]);

      const result = await controller.checkAi();

      expect(result.status).toBe('ok');
      expect(result.providers.openai).toBe('reachable');
      expect(result.providers.anthropic).toBe('reachable');
    });

    it('should report degraded status if providers fail', async () => {
      mockGenerateEmbedding.mockRejectedValue(new Error('Quota exceeded'));
      mockAnthropicCreateMessage.mockRejectedValueOnce(new Error('Rate limit'));

      const result = await controller.checkAi();

      expect(result.status).toBe('degraded');
      expect(result.providers.openai).toEqual({
        status: 'unreachable',
        error: 'Quota exceeded',
      });
      expect(result.providers.anthropic).toEqual({
        status: 'unreachable',
        error: 'Rate limit',
      });
    });
  });

  describe('getMetrics', () => {
    it('should call telemetryService getMetricsResponse', () => {
      mockGetMetricsResponse.mockReturnValue('prometheus-metrics');

      const result = controller.getMetrics();

      expect(result).toBe('prometheus-metrics');
    });
  });
});
