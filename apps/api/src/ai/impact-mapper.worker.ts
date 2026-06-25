import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../queue/queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { VectorService } from './vector.service';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { AIProvider } from './ai-provider.interface';
import { TelemetryService } from '../common/telemetry.service';
import { AuditService } from '../audit/audit.service';
import { EmbeddingService } from './embedding.service';
import { AiRateLimiterService } from './ai-rate-limiter.service';

@Injectable()
export class ImpactMapperWorker implements OnModuleInit {
  private readonly logger = new Logger(ImpactMapperWorker.name);
  private provider: AIProvider;

  constructor(
    private readonly queueService: QueueService,
    private readonly prisma: PrismaService,
    private readonly vectorService: VectorService,
    private readonly gemini: GeminiProvider,
    private readonly openai: OpenAIProvider,
    private readonly telemetry: TelemetryService,
    private readonly audit: AuditService,
    private readonly embeddingService: EmbeddingService,
    private readonly rateLimiter: AiRateLimiterService,
  ) {
    const providerName = process.env.AI_PROVIDER || 'gemini';
    this.provider = providerName === 'openai' ? this.openai : this.gemini;
  }

  onModuleInit() {
    this.queueService.registerHandler(
      'impact-mapping',
      async (data: {
        documentId: string;
        orgId: string;
        obligationId: string;
      }) => {
        await this.processImpactMapping(
          data.documentId,
          data.orgId,
          data.obligationId,
        );
      },
    );
  }

  async processImpactMapping(
    documentId: string,
    orgId: string,
    obligationId: string,
  ) {
    const startTime = Date.now();
    this.logger.log(
      `Mapping document ${documentId} against obligation ${obligationId}`,
    );

    try {
      // Fetch Document and Obligation details
      const doc = await this.prisma.internalDocument.findUnique({
        where: { id: documentId },
      });
      const ob = await this.prisma.obligation.findUnique({
        where: { id: obligationId },
      });

      if (!doc || !ob || !doc.contentText) {
        this.logger.warn(
          `Missing document/obligation details or text is empty.`,
        );
        return;
      }

      const docText = doc.contentText;
      const obText = `${ob.title}: ${ob.description}`;

      // --- STAGE 1: Keyword pre-filter ---
      const complianceKeywords = [
        'sovereignty',
        'data',
        'audit',
        'privacy',
        'tax',
        'employee',
        'operational',
        'security',
        'license',
        'obligations',
      ];
      const hasKeywords = complianceKeywords.some(
        (k) =>
          docText.toLowerCase().includes(k) || obText.toLowerCase().includes(k),
      );

      if (!hasKeywords) {
        this.logger.log(
          `[Stage 1] Keyword filter mismatch for "${doc.name}" vs "${ob.title}". Skipping LLM.`,
        );
        return;
      }

      // --- STAGE 2: Embedding Similarity ---
      // 1. Get or generate Document embedding
      const docEmbedding = await this.prisma.embedding.findFirst({
        where: { entityType: 'Document', entityId: doc.id },
      });

      let docVector: number[];
      if (!docEmbedding) {
        await this.rateLimiter.checkAndConsume(orgId, 'embedding');
        docVector = await this.embeddingService.generateEmbedding(
          docText.substring(0, 1000),
        );
        try {
          await this.embeddingService.storeEmbedding(
            'Document',
            doc.id,
            docVector,
            'openai',
          );
        } catch (dbErr) {
          this.logger.warn(
            `Failed to store doc embedding vector: ${dbErr.message}`,
          );
        }
      } else {
        docVector = (docEmbedding as any).vector;
      }

      // 2. Fetch obligation embedding vector
      const obEmbedding = await this.prisma.embedding.findFirst({
        where: { entityType: 'Obligation', entityId: ob.id },
      });

      const similarityThreshold = parseFloat(
        process.env.SIMILARITY_THRESHOLD || '0.65',
      );
      const autoReviewThreshold = parseFloat(
        process.env.AUTO_REVIEW_THRESHOLD || '0.90',
      );

      let isSimilar = false;
      let similarityScore = 0.85; // Default mock score if vector comparison is offline

      const obEmbeddingAny = obEmbedding as any;
      if (docVector && obEmbeddingAny?.vector) {
        // Calculate similarity using cosine distance simulation or raw queries
        const obVector = obEmbeddingAny.vector;
        similarityScore = this.cosineSimilarity(docVector, obVector);
        isSimilar = similarityScore > similarityThreshold; // Similarity threshold
      } else {
        isSimilar = true; // Fallback to proceed in offline environments
      }

      if (!isSimilar) {
        this.logger.log(
          `[Stage 2] Similarity mismatch (score: ${similarityScore.toFixed(2)}). Skipping LLM.`,
        );
        return;
      }

      // --- STAGE 3: LLM Reasoning ---
      this.logger.log(
        `[Stage 3] Matching verified. Querying LLM for reasoning details...`,
      );
      await this.rateLimiter.checkAndConsume(orgId, 'impact_map');
      const assessmentResult = await this.provider.assessImpact(
        docText,
        obText,
      );

      // Create/Update the assessment log
      const existing = await this.prisma.impactAssessment.findFirst({
        where: { orgId, documentId, obligationId },
      });

      const statusValue =
        assessmentResult.confidence >= autoReviewThreshold
          ? 'APPROVED'
          : 'PENDING_REVIEW';
      const dataPayload = {
        orgId,
        regulationId: ob.regulationId || 'LEGACY_REG',
        documentId,
        obligationId: ob.id,
        isAffected: true,
        urgency: ob.severity,
        affectedSections: [ob.articleReference || 'General Compliance Section'],
        reason: assessmentResult.reasoning,
        reasoning: assessmentResult.reasoning,
        suggestedAction: `Verify and align "${doc.name}" with legal standard: ${ob.title}.`,
        aiConfidence: assessmentResult.confidence,
        status: statusValue,
      };

      let assessmentId: string;
      if (existing) {
        await this.prisma.impactAssessment.update({
          where: { id: existing.id },
          data: dataPayload,
        });
        assessmentId = existing.id;
      } else {
        const created = await this.prisma.impactAssessment.create({
          data: dataPayload,
        });
        assessmentId = created.id;
      }

      // Log in audit log
      await this.audit.log({
        orgId,
        action: 'IMPACT_ASSESSMENT_CREATED',
        entityType: 'ImpactAssessment',
        entityId: assessmentId,
        metadata: {
          documentId,
          obligationId,
          impactLevel: assessmentResult.impactLevel,
          confidence: assessmentResult.confidence,
        },
      });

      const duration = Date.now() - startTime;
      this.telemetry.recordDuration('impact_mapping', duration);
      this.logger.log(`Successfully completed mapping. Status: PENDING_REVIEW`);
    } catch (err) {
      this.logger.error(`Impact mapping failed: ${err.message}`);
      this.telemetry.recordDuration('impact_mapping', Date.now() - startTime);
      throw err;
    }
  }

  private cosineSimilarity(vecA: number[], vecB: number[]): number {
    let dotProduct = 0.0;
    let normA = 0.0;
    let normB = 0.0;
    const len = Math.min(vecA.length, vecB.length);

    for (let i = 0; i < len; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    if (normA === 0 || normB === 0) return 0.0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }
}
