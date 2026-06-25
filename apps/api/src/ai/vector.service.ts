import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmbeddingService } from './embedding.service';

@Injectable()
export class VectorService {
  private readonly logger = new Logger(VectorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddingService: EmbeddingService,
  ) {}

  async generateEmbedding(text: string): Promise<number[]> {
    return this.embeddingService.generateEmbedding(text);
  }

  async findSimilarEntities(
    vector: number[],
    entityType: string,
    limit = 5,
  ): Promise<{ entityId: string; similarity: number }[]> {
    try {
      // Execute raw SQL query for cosine distance using pgvector operator <=>
      const results = await this.prisma.$queryRawUnsafe<any[]>(
        `SELECT "entityId", 1 - ("vector" <=> $1::vector) as similarity
         FROM "Embedding"
         WHERE "entityType" = $2
         ORDER BY "vector" <=> $1::vector ASC
         LIMIT $3`,
        vector,
        entityType,
        limit,
      );

      return results.map((r) => ({
        entityId: r.entityId,
        similarity: Number(r.similarity),
      }));
    } catch (err) {
      this.logger.warn(
        `pgvector similarity search failed: ${err.message}. Defaulting to mock distance array.`,
      );
      // Fallback response for offline environments
      return [];
    }
  }
}
