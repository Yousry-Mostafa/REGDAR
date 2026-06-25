import { Controller, Get, Header } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from '../documents/extraction/s3.service';
import { TelemetryService } from '../common/telemetry.service';
import { QueueService } from '../queue/queue.service';
import { OpenAIProvider } from '../ai/providers/openai.provider';
import Anthropic from '@anthropic-ai/sdk';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3Service: S3Service,
    private readonly telemetryService: TelemetryService,
    private readonly queueService: QueueService,
    private readonly openaiProvider: OpenAIProvider,
  ) {}

  @Get()
  async check() {
    let dbStatus = 'healthy';
    let s3Status = 'healthy';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'unhealthy';
    }

    try {
      if (
        !process.env.AWS_ACCESS_KEY_ID ||
        !process.env.AWS_SECRET_ACCESS_KEY
      ) {
        s3Status = 'unconfigured';
      }
    } catch {
      s3Status = 'unhealthy';
    }

    const isHealthy = dbStatus === 'healthy' && s3Status !== 'unhealthy';

    return {
      status: isHealthy ? 'OK' : 'ERROR',
      timestamp: new Date().toISOString(),
      services: {
        database: { status: dbStatus },
        storage: {
          status: s3Status,
          bucket: process.env.AWS_S3_BUCKET || 'regdar-documents',
        },
        memory: {
          free: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
          total:
            Math.round(process.memoryUsage().heapTotal / 1024 / 1024) + 'MB',
        },
      },
    };
  }

  @Get('db')
  async checkDb() {
    const start = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      const latency = Date.now() - start;
      return {
        status: 'ok',
        latency_ms: latency,
      };
    } catch (err) {
      return {
        status: 'degraded',
        error: err.message,
      };
    }
  }

  @Get('queue')
  async checkQueue() {
    try {
      const stats = await this.queueService.getQueueStats();
      return {
        status: 'healthy',
        ...stats,
      };
    } catch (err) {
      return {
        status: 'unhealthy',
        error: err.message,
      };
    }
  }

  @Get('ai')
  async checkAi() {
    let openaiStatus = 'unconfigured';
    let openaiError: string | undefined;
    if (process.env.OPENAI_API_KEY) {
      try {
        await this.openaiProvider.generateEmbedding('ping');
        openaiStatus = 'healthy';
      } catch (err) {
        openaiStatus = 'unhealthy';
        openaiError = err.message;
      }
    }

    let anthropicStatus = 'unconfigured';
    let anthropicError: string | undefined;
    if (process.env.ANTHROPIC_API_KEY) {
      try {
        const anthropic = new Anthropic({
          apiKey: process.env.ANTHROPIC_API_KEY,
        });
        await anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'ping' }],
        });
        anthropicStatus = 'reachable';
      } catch (err) {
        anthropicStatus = 'unreachable';
        anthropicError = err.message;
      }
    }

    const isHealthy =
      (openaiStatus === 'healthy' || openaiStatus === 'unconfigured') &&
      (anthropicStatus === 'reachable' || anthropicStatus === 'unconfigured');

    return {
      status: isHealthy ? 'ok' : 'degraded',
      providers: {
        openai: openaiError
          ? { status: 'unreachable', error: openaiError }
          : openaiStatus === 'healthy'
            ? 'reachable'
            : openaiStatus,
        anthropic: anthropicError
          ? { status: anthropicStatus, error: anthropicError }
          : anthropicStatus,
      },
    };
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  getMetrics(): string {
    return this.telemetryService.getMetricsResponse();
  }
}
