import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { VectorService } from './vector.service';
import { EmbeddingService } from './embedding.service';
import { AiRateLimiterService } from './ai-rate-limiter.service';
import { AiWorker } from './ai.worker';
import { ImpactMapperWorker } from './impact-mapper.worker';
import { QueueModule } from '../queue/queue.module';
import { PrismaModule } from '../prisma/prisma.module';
import { EmailModule } from '../email/email.module';
import { AuditModule } from '../audit/audit.module';
import { TelemetryService } from '../common/telemetry.service';
import { UsageModule } from '../common/usage.module';
import { ImpactMappingWorker } from '../queue/workers/impact-mapping.worker';

@Module({
  imports: [QueueModule, PrismaModule, EmailModule, AuditModule, UsageModule],
  providers: [
    AiService,
    GeminiProvider,
    OpenAIProvider,
    VectorService,
    EmbeddingService,
    AiRateLimiterService,
    AiWorker,
    ImpactMapperWorker,
    TelemetryService,
    ImpactMappingWorker,
  ],
  exports: [
    AiService,
    GeminiProvider,
    OpenAIProvider,
    VectorService,
    EmbeddingService,
    AiRateLimiterService,
    AiWorker,
    ImpactMapperWorker,
  ],
})
export class AiModule {}
