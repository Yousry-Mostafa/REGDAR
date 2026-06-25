import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
} from '@nestjs/common';
import { QueueService } from '../queue/queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { ScraperService } from './scraper.service';
import { NormalizationService } from './normalization.service';
import { AuditService } from '../audit/audit.service';
import { TelemetryService } from '../common/telemetry.service';
import { ScraperRegistry } from './scrapers/scraper.registry';
import { ObligationExtractor } from './obligation-extractor.service';
import { OpenAIProvider } from '../ai/providers/openai.provider';
import { EmbeddingService } from '../ai/embedding.service';
import { createHash } from 'crypto';

@Injectable()
export class RegulationsService implements OnModuleInit {
  private readonly logger = new Logger(RegulationsService.name);

  constructor(
    private readonly queueService: QueueService,
    private readonly prisma: PrismaService,
    private readonly scraperService: ScraperService,
    private readonly normalizationService: NormalizationService,
    private readonly auditService: AuditService,
    private readonly telemetryService: TelemetryService,
    private readonly scraperRegistry: ScraperRegistry,
    private readonly obligationExtractor: ObligationExtractor,
    private readonly openaiProvider: OpenAIProvider,
    private readonly embeddingService: EmbeddingService,
  ) {}

  onModuleInit() {
    this.queueService.registerHandler('regulation-scraping', async () => {
      await this.runScrapingJob();
    });
  }

  async triggerScrape(url: string, jurisdiction: string) {
    let source = await this.prisma.regulationSource.findFirst({
      where: { url },
    });

    if (!source) {
      source = await this.prisma.regulationSource.create({
        data: {
          name: url.includes('federalregister')
            ? 'US Federal Register'
            : 'EUR-Lex EU Law',
          type: url.includes('federalregister')
            ? 'regulatory_website'
            : 'legal_publication',
          jurisdiction,
          url,
        },
      });
    }

    await this.queueService.addJob('regulation-scraping', {
      sourceId: source.id,
    });
  }

  async triggerAllSources() {
    await this.queueService.addJob('regulation-scraping', {});
  }

  async runScrapingJob() {
    const startTime = Date.now();
    this.logger.log('Running scraping job for all registered sources...');
    try {
      const allScrapers = this.scraperRegistry.getAllScrapers();
      for (const entry of allScrapers) {
        const { jurisdiction, scraper } = entry;
        try {
          const scraped = await scraper.scrape();
          for (const item of scraped) {
            // Upsert the regulation in the main Regulation table
            const regulation = await this.prisma.regulation.upsert({
              where: {
                regulation_source_unique: {
                  sourceUrl: item.sourceUrl,
                  jurisdiction,
                },
              },
              update: {
                title: item.title,
                contentText: item.contentText,
                publishedAt: item.publishedAt,
              },
              create: {
                jurisdiction,
                title: item.title,
                sourceUrl: item.sourceUrl,
                contentText: item.contentText,
                publishedAt: item.publishedAt,
              },
            });

            // Extract and store obligations if not already extracted
            const obligationsCount = await this.prisma.obligation.count({
              where: { regulationId: regulation.id },
            });

            if (obligationsCount === 0) {
              this.logger.log(
                `Extracting obligations for regulation: ${regulation.title}`,
              );
              const extracted = await this.obligationExtractor.extract(
                item.contentText,
                item.title,
              );

              for (const ob of extracted) {
                const dbObligation = await this.prisma.obligation.create({
                  data: {
                    regulationId: regulation.id,
                    title: ob.title,
                    description: ob.description,
                    category: ob.category,
                    severity: ob.severity,
                    articleReference: ob.articleReference,
                    confidence: ob.confidence,
                  },
                });

                // Generate embedding vector for semantic search
                const embeddingText = `${ob.title}: ${ob.description} (${ob.category})`;
                try {
                  const vector =
                    await this.openaiProvider.generateEmbedding(embeddingText);
                  await this.embeddingService.storeEmbedding(
                    'Obligation',
                    dbObligation.id,
                    vector,
                    'openai',
                  );
                } catch (embErr) {
                  this.logger.warn(
                    `Failed to generate embedding for obligation ${dbObligation.id}: ${embErr.message}`,
                  );
                }
              }
            }
          }
        } catch (scraperErr) {
          this.logger.error(
            `Error executing scraper for ${jurisdiction}: ${scraperErr.message}`,
          );
        }
      }
      const duration = Date.now() - startTime;
      this.telemetryService.recordDuration('scraper', duration);
    } catch (err) {
      this.logger.error(`Scraping job failed: ${err.message}`);
      this.telemetryService.incrementScraperFailures();
      throw err;
    }
  }

  async runDailyImpactMapping() {
    this.logger.log(
      'Running daily impact mapping for newly ingested regulations...',
    );
    try {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const newRegulations = await this.prisma.regulation.findMany({
        where: {
          createdAt: {
            gte: oneDayAgo,
          },
        },
        include: {
          obligationsList: true,
        },
      });

      if (newRegulations.length === 0) {
        this.logger.log(
          'No newly ingested regulations found in the last 24 hours.',
        );
        return;
      }

      const docs = await this.prisma.internalDocument.findMany({
        where: { extractionStatus: 'completed' },
      });

      this.logger.log(
        `Enqueuing impact mapping for ${docs.length} documents against ${newRegulations.length} new regulations.`,
      );

      for (const doc of docs) {
        for (const reg of newRegulations) {
          for (const ob of reg.obligationsList) {
            await this.queueService.addJob('impact-mapping', {
              documentId: doc.id,
              orgId: doc.orgId,
              obligationId: ob.id,
            });
          }
        }
      }
    } catch (err) {
      this.logger.error(`Daily impact mapping failed: ${err.message}`);
    }
  }

  async listAllRegulations(params: {
    jurisdiction?: string;
    search?: string;
    orgId: string;
    page: number;
    limit: number;
  }) {
    const skip = (params.page - 1) * params.limit;
    const where: any = {};

    if (params.jurisdiction) {
      where.jurisdiction = params.jurisdiction;
    }

    if (params.search) {
      where.title = {
        contains: params.search,
        mode: 'insensitive',
      };
    }

    const [regulations, total] = await Promise.all([
      this.prisma.regulation.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        skip,
        take: params.limit,
        include: {
          orgDismissals: {
            where: { orgId: params.orgId },
          },
        },
      }),
      this.prisma.regulation.count({ where }),
    ]);

    return {
      data: regulations.map((reg) => ({
        ...reg,
        isDismissed: reg.orgDismissals.length > 0,
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  }

  async submitManualRegulation(params: {
    orgId: string;
    userId?: string;
    title: string;
    jurisdiction: string;
    contentText: string;
    sourceUrl?: string;
    publishedAt?: Date;
  }) {
    const fingerprint = createHash('sha256')
      .update(
        `${params.jurisdiction}:${params.sourceUrl || params.contentText}`,
      )
      .digest('hex')
      .slice(0, 24);
    const sourceUrl =
      params.sourceUrl || `manual://${params.orgId}/${fingerprint}`;

    const regulation = await this.prisma.regulation.upsert({
      where: {
        regulation_source_unique: {
          sourceUrl,
          jurisdiction: params.jurisdiction,
        },
      },
      update: {
        title: params.title,
        contentText: params.contentText,
        publishedAt: params.publishedAt || new Date(),
        detectedAt: new Date(),
      },
      create: {
        jurisdiction: params.jurisdiction,
        title: params.title,
        sourceUrl,
        contentText: params.contentText,
        publishedAt: params.publishedAt || new Date(),
      },
    });

    const obligationsCount = await this.prisma.obligation.count({
      where: { regulationId: regulation.id },
    });

    if (obligationsCount === 0) {
      const extracted = await this.obligationExtractor.extract(
        params.contentText,
        params.title,
      );

      for (const ob of extracted) {
        const dbObligation = await this.prisma.obligation.create({
          data: {
            regulationId: regulation.id,
            title: ob.title,
            description: ob.description,
            category: ob.category,
            severity: ob.severity,
            articleReference: ob.articleReference,
            confidence: ob.confidence,
          },
        });

        try {
          const embeddingText = `${ob.title}: ${ob.description} (${ob.category})`;
          const vector =
            await this.openaiProvider.generateEmbedding(embeddingText);
          await this.embeddingService.storeEmbedding(
            'Obligation',
            dbObligation.id,
            vector,
            'openai',
          );
        } catch (err) {
          this.logger.warn(
            `Failed to generate embedding for manual obligation ${dbObligation.id}: ${err.message}`,
          );
        }
      }
    }

    await this.auditService.log({
      orgId: params.orgId,
      userId: params.userId,
      action: 'REGULATION_MANUALLY_SUBMITTED',
      entityType: 'Regulation',
      entityId: regulation.id,
      metadata: {
        title: regulation.title,
        jurisdiction: regulation.jurisdiction,
        sourceUrl,
      },
    });

    return this.getRegulationDetails(regulation.id, params.orgId);
  }

  async getRegulationDetails(id: string, orgId: string) {
    const regulation = await this.prisma.regulation.findUnique({
      where: { id },
      include: {
        obligationsList: {
          include: {
            assessments: {
              where: { orgId },
              include: {
                document: true,
              },
            },
          },
        },
        orgDismissals: {
          where: { orgId },
        },
      },
    });

    if (!regulation) {
      throw new NotFoundException('Regulation not found');
    }

    return {
      ...regulation,
      isDismissed: regulation.orgDismissals.length > 0,
    };
  }

  async dismissRegulation(id: string, orgId: string) {
    const reg = await this.prisma.regulation.findUnique({ where: { id } });
    if (!reg) throw new NotFoundException('Regulation not found');

    await this.prisma.regulationOrgDismissal.upsert({
      where: {
        orgId_regulationId: {
          orgId,
          regulationId: id,
        },
      },
      update: {},
      create: {
        orgId,
        regulationId: id,
      },
    });

    return { success: true };
  }

  async undismissRegulation(id: string, orgId: string) {
    const reg = await this.prisma.regulation.findUnique({ where: { id } });
    if (!reg) throw new NotFoundException('Regulation not found');

    try {
      await this.prisma.regulationOrgDismissal.delete({
        where: {
          orgId_regulationId: {
            orgId,
            regulationId: id,
          },
        },
      });
    } catch {
      // Ignore if not exists
    }

    return { success: true };
  }

  // Legacy list methods (retained for compatibility/tests)
  async listRegulations(jurisdiction?: string) {
    const where: any = {};
    if (jurisdiction) {
      where.regulationSource = { jurisdiction };
    }
    return this.prisma.regulationVersion.findMany({
      where,
      orderBy: { publicationDate: 'desc' },
      include: {
        regulationSource: true,
      },
    });
  }

  async listSources() {
    return this.prisma.regulationSource.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async listChanges() {
    return this.prisma.regulationChange.findMany({
      orderBy: { detectedAt: 'desc' },
      include: {
        regulationSource: true,
        oldVersion: true,
        newVersion: true,
      },
    });
  }

  async listObligations(category?: string) {
    const where = category ? { category: category as any } : {};
    return this.prisma.obligation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        regulationVersion: {
          include: {
            regulationSource: true,
          },
        },
      },
    });
  }
}
