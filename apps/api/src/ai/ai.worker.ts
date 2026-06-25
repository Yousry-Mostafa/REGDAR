import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../queue/queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { AIProvider } from './ai-provider.interface';
import { TelemetryService } from '../common/telemetry.service';
import { AuditService } from '../audit/audit.service';
import { ObligationCategory, Severity } from '@prisma/client';
import { z } from 'zod';
import { EmbeddingService } from './embedding.service';
import { AiRateLimiterService } from './ai-rate-limiter.service';

// Zod schema to validate extracted obligations contract
const ObligationSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  category: z.nativeEnum(ObligationCategory),
  severity: z.nativeEnum(Severity),
  articleReference: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

const ExtractionPayloadSchema = z.object({
  obligations: z.array(ObligationSchema),
});

@Injectable()
export class AiWorker implements OnModuleInit {
  private readonly logger = new Logger(AiWorker.name);
  private provider: AIProvider;

  constructor(
    private readonly queueService: QueueService,
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiProvider,
    private readonly openai: OpenAIProvider,
    private readonly telemetry: TelemetryService,
    private readonly audit: AuditService,
    private readonly embeddingService: EmbeddingService,
    private readonly rateLimiter: AiRateLimiterService,
  ) {
    // Resolve active AI provider (default: gemini)
    const providerName = process.env.AI_PROVIDER || 'gemini';
    this.provider = providerName === 'openai' ? this.openai : this.gemini;
    this.logger.log(
      `Active AI Ingestion Provider: ${this.provider.name.toUpperCase()}`,
    );
  }

  onModuleInit() {
    this.queueService.registerHandler(
      'ai-extraction',
      async (data: { regulationVersionId: string; rawText: string }) => {
        await this.processExtraction(data.regulationVersionId, data.rawText);
      },
    );
  }

  async processExtraction(regulationVersionId: string, rawText: string) {
    const startTime = Date.now();
    this.logger.log(
      `Running AI obligation extraction for version: ${regulationVersionId}`,
    );

    const promptVersion = 'v1.0.0';
    const temperature = 0.1;
    const modelName =
      this.provider.name === 'openai' ? 'gpt-4o-mini' : 'gemini-1.5-flash';

    try {
      // 1. Extract obligations using active provider
      await this.rateLimiter.checkAndConsume('SYSTEM', 'extraction');
      const obligationsRaw = await this.provider.extractObligations(rawText);

      // 2. Validate payload contract using Zod
      const parseResult = ExtractionPayloadSchema.safeParse({
        obligations: obligationsRaw,
      });

      if (!parseResult.success) {
        this.logger.error(
          `Zod contract validation failed: ${parseResult.error.message}`,
        );

        // Log prompt execution failure
        await this.prisma.promptExecution.create({
          data: {
            promptVersion,
            model: modelName,
            temperature,
            tokensUsed: 0,
            costEstimate: 0.0,
            outputValid: false,
            error: `Zod validation error: ${parseResult.error.message}`,
          },
        });

        throw new Error(
          `AI generated JSON output is invalid: ${parseResult.error.message}`,
        );
      }

      const verifiedObligations = parseResult.data.obligations;

      // 3. Save obligations and generate embeddings
      for (const item of verifiedObligations) {
        const obligation = await this.prisma.obligation.create({
          data: {
            regulationVersionId,
            title: item.title,
            description: item.description,
            category: item.category,
            severity: item.severity,
            articleReference: item.articleReference,
            confidence: item.confidence,
          },
        });

        // Compute embedding for the obligation text details
        const embeddingText = `${item.title}: ${item.description} (${item.category})`;
        await this.rateLimiter.checkAndConsume('SYSTEM', 'embedding');
        const vector =
          await this.embeddingService.generateEmbedding(embeddingText);

        // Store vector embedding using pgvector via EmbeddingService
        await this.embeddingService.storeEmbedding(
          'Obligation',
          obligation.id,
          vector,
          'openai',
        );

        this.logger.log(
          `Saved obligation "${item.title}" and generated pgvector embedding.`,
        );
      }

      // Log success prompt execution
      await this.prisma.promptExecution.create({
        data: {
          promptVersion,
          model: modelName,
          temperature,
          tokensUsed: Math.round(
            (rawText.length + JSON.stringify(verifiedObligations).length) / 4,
          ),
          costEstimate: this.provider.name === 'openai' ? 0.002 : 0.0005,
          outputValid: true,
        },
      });

      // Write to audit trail
      await this.audit.log({
        orgId: 'SYSTEM',
        action: 'OBLIGATION_EXTRACTION_SUCCESS',
        entityType: 'RegulationVersion',
        entityId: regulationVersionId,
        metadata: {
          obligationCount: verifiedObligations.length,
          model: modelName,
        },
      });

      // 4. Trigger Impact Mapping for ALL documents!
      const documents = await this.prisma.internalDocument.findMany({
        where: { extractionStatus: 'completed' },
      });

      const dbObligations = await this.prisma.obligation.findMany({
        where: { regulationVersionId },
      });

      this.logger.log(
        `Enqueuing impact mapping for ${documents.length} documents against ${dbObligations.length} obligations.`,
      );
      for (const doc of documents) {
        for (const ob of dbObligations) {
          await this.queueService.addJob('impact-mapping', {
            documentId: doc.id,
            orgId: doc.orgId,
            obligationId: ob.id,
          });
        }
      }

      const duration = Date.now() - startTime;
      this.telemetry.recordDuration('obligation_extraction', duration);
    } catch (err) {
      this.logger.error(`AI Extraction job failed: ${err.message}`);
      this.telemetry.recordDuration(
        'obligation_extraction',
        Date.now() - startTime,
      );
      throw err; // retryable BullMQ failure
    }
  }
}
