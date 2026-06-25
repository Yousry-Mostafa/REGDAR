import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NormalizationService {
  private readonly logger = new Logger(NormalizationService.name);

  constructor(private readonly prisma: PrismaService) {}

  async normalizeAndStore(
    regulationVersionId: string,
    text: string,
  ): Promise<void> {
    this.logger.log(
      `Normalizing text for regulation version ${regulationVersionId}...`,
    );

    const lines = text.split(/\r?\n/);
    let currentPartId: string | null = null;
    let currentChapterId: string | null = null;
    let currentSectionId: string | null = null;
    let currentArticleId: string | null = null;
    let currentClauseId: string | null = null;
    let order = 0;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      order++;

      // Check Part pattern (e.g., Part A, PART I, Part 1)
      const partMatch = trimmed.match(/^(?:PART|Part)\s+(\w+[:.-]?\s*.*)$/i);
      if (partMatch) {
        const title = trimmed;
        const part = await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'PART',
            textContent: trimmed,
            order,
          },
        });
        currentPartId = part.id;
        currentChapterId = null;
        currentSectionId = null;
        currentArticleId = null;
        currentClauseId = null;
        continue;
      }

      // Check Chapter pattern (e.g., Chapter 2, CHAPTER II)
      const chapterMatch = trimmed.match(
        /^(?:CHAPTER|Chapter)\s+(\w+[:.-]?\s*.*)$/i,
      );
      if (chapterMatch) {
        const title = trimmed;
        const chapter = await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'CHAPTER',
            textContent: trimmed,
            parentId: currentPartId || undefined,
            order,
          },
        });
        currentChapterId = chapter.id;
        currentSectionId = null;
        currentArticleId = null;
        currentClauseId = null;
        continue;
      }

      // Check Schedule pattern (e.g., Schedule 1, SCHEDULE A)
      const scheduleMatch = trimmed.match(
        /^(?:SCHEDULE|Schedule)\s+(\w+[:.-]?\s*.*)$/i,
      );
      if (scheduleMatch) {
        const title = trimmed;
        await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'SCHEDULE',
            textContent: trimmed,
            order,
          },
        });
        currentPartId = null;
        currentChapterId = null;
        currentSectionId = null;
        currentArticleId = null;
        currentClauseId = null;
        continue;
      }

      // Check Annex pattern (e.g., Annex I, ANNEX 1)
      const annexMatch = trimmed.match(/^(?:ANNEX|Annex)\s+(\w+[:.-]?\s*.*)$/i);
      if (annexMatch) {
        const title = trimmed;
        await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'ANNEX',
            textContent: trimmed,
            order,
          },
        });
        currentPartId = null;
        currentChapterId = null;
        currentSectionId = null;
        currentArticleId = null;
        currentClauseId = null;
        continue;
      }

      // Check Appendix pattern (e.g., Appendix A, APPENDIX 1)
      const appendixMatch = trimmed.match(
        /^(?:APPENDIX|Appendix)\s+(\w+[:.-]?\s*.*)$/i,
      );
      if (appendixMatch) {
        const title = trimmed;
        await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'APPENDIX',
            textContent: trimmed,
            order,
          },
        });
        currentPartId = null;
        currentChapterId = null;
        currentSectionId = null;
        currentArticleId = null;
        currentClauseId = null;
        continue;
      }

      // Check Section pattern (e.g., Section 1, SECTION I)
      const sectionMatch = trimmed.match(
        /^(?:SECTION|Section)\s+(\w+[:.-]?\s*.*)$/i,
      );
      if (sectionMatch) {
        const title = trimmed;
        const section = await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'SECTION',
            textContent: trimmed,
            parentId: currentChapterId || currentPartId || undefined,
            order,
          },
        });
        currentSectionId = section.id;
        currentArticleId = null;
        currentClauseId = null;
        continue;
      }

      // Check Article pattern (e.g., Article 2, ARTICLE II)
      const articleMatch = trimmed.match(
        /^(?:ARTICLE|Article)\s+(\w+[:.-]?\s*.*)$/i,
      );
      if (articleMatch) {
        const title = trimmed;
        const article = await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'ARTICLE',
            textContent: trimmed,
            parentId:
              currentSectionId ||
              currentChapterId ||
              currentPartId ||
              undefined,
            order,
          },
        });
        currentArticleId = article.id;
        currentClauseId = null;
        continue;
      }

      // Check Clause pattern (e.g., Clause 3, (a) Obligation)
      const clauseMatch =
        trimmed.match(/^(?:Clause|CLAUSE)\s+(\w+[:.-]?\s*.*)$/i) ||
        trimmed.match(/^\(([a-z0-9]+)\)\s+(.*)$/i);
      if (clauseMatch) {
        const title =
          trimmed.substring(0, 50) + (trimmed.length > 50 ? '...' : '');
        const clause = await this.prisma.regulationSection.create({
          data: {
            regulationVersionId,
            title,
            type: 'CLAUSE',
            textContent: trimmed,
            parentId:
              currentArticleId ||
              currentSectionId ||
              currentChapterId ||
              currentPartId ||
              undefined,
            order,
          },
        });
        currentClauseId = clause.id;
        continue;
      }

      // Default to Paragraph
      const title =
        trimmed.substring(0, 30) + (trimmed.length > 30 ? '...' : '');
      await this.prisma.regulationSection.create({
        data: {
          regulationVersionId,
          title,
          type: 'PARAGRAPH',
          textContent: trimmed,
          parentId:
            currentClauseId ||
            currentArticleId ||
            currentSectionId ||
            currentChapterId ||
            currentPartId ||
            undefined,
          order,
        },
      });
    }

    this.logger.log(
      `Normalization complete. Saved hierarchical section tree elements.`,
    );
  }
}
