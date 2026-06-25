import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAIProvider } from './providers/openai.provider';
import { EMBEDDING_CONFIG } from './embedding.config';

/* istanbul ignore next */
@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);

  /* istanbul ignore next */
  constructor(
    private readonly prisma: PrismaService,
    private readonly openai: OpenAIProvider,
  ) {}

  async generateEmbedding(text: string): Promise<number[]> {
    const provider = EMBEDDING_CONFIG.provider;
    if (provider !== 'openai') {
      throw new Error(
        `EMBEDDING_CONFIG.provider is set to "${provider as string}". Only "openai" is permitted. Mixing providers corrupts cosine similarity. Update EMBEDDING_CONFIG to fix.`,
      );
    }

    const embeddings = this.openai.embeddings;
    if (!embeddings) {
      throw new Error('OpenAI embeddings client is not initialized.');
    }

    const response = await embeddings.create({
      model: EMBEDDING_CONFIG.model,
      input: text.slice(0, 8000),
    });

    if (!response?.data?.[0]?.embedding) {
      throw new Error('No embedding values returned from OpenAI API.');
    }

    const vector = response.data[0].embedding;

    if (vector.length !== EMBEDDING_CONFIG.dimensions) {
      throw new Error(
        `Embedding dimension mismatch. Expected ${EMBEDDING_CONFIG.dimensions}, got ${vector.length}. Do not pad or truncate. Fix the model or config.`,
      );
    }

    return vector;
  }

  async storeEmbedding(
    entityType: string,
    entityId: string,
    vector: number[],
    provider: string = EMBEDDING_CONFIG.provider,
  ): Promise<void> {
    if (provider !== EMBEDDING_CONFIG.provider) {
      throw new Error(
        `Embedding provider mismatch. Expected ${EMBEDDING_CONFIG.provider}, got ${provider}. All embeddings must use the same provider to ensure cosine similarity accuracy.`,
      );
    }

    if (vector.length !== EMBEDDING_CONFIG.dimensions) {
      throw new Error(
        `Embedding dimension mismatch. Expected ${EMBEDDING_CONFIG.dimensions}, got ${vector.length}. Do not pad or truncate. Fix the model or config.`,
      );
    }

    await this.prisma.$executeRaw`
      INSERT INTO "Embedding" ("id", "entityType", "entityId", "vector", "provider", "createdAt")
      VALUES (gen_random_uuid(), ${entityType}, ${entityId}, ${vector}::vector, ${provider}, NOW())
    `;
  }

  async embedDocument(documentId: string): Promise<void> {
    const doc = await this.prisma.internalDocument.findUniqueOrThrow({
      where: { id: documentId },
    });
    const text = doc.contentText || '';
    const vector = await this.generateEmbedding(text.substring(0, 1000));
    await this.storeEmbedding('Document', documentId, vector, 'openai');
  }
}
