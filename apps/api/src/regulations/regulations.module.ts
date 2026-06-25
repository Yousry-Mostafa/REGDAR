import { Module } from '@nestjs/common';
import { RegulationsController } from './regulations.controller';
import { RegulationsService } from './regulations.service';
import { ScraperService } from './scraper.service';
import { NormalizationService } from './normalization.service';
import { QueueModule } from '../queue/queue.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { UsageModule } from '../common/usage.module';
import { TelemetryService } from '../common/telemetry.service';
import { AiModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';

// Scrapers & Ingestion Engine
import { EgyptCbeScraper } from './scrapers/egypt-cbe.scraper';
import { EgyptFraScraper } from './scrapers/egypt-fra.scraper';
import { UaeTdraScraper } from './scrapers/uae-tdra.scraper';
import { SaudiSamaScraper } from './scrapers/saudi-sama.scraper';
import { EuGdprScraper } from './scrapers/eu-gdpr.scraper';
import { ScraperRegistry } from './scrapers/scraper.registry';
import { ObligationExtractor } from './obligation-extractor.service';
import { RegulationScheduler } from './regulation.scheduler';
import { httpClientProvider } from './scrapers/http-client.provider';

@Module({
  imports: [
    QueueModule,
    PrismaModule,
    AuditModule,
    UsageModule,
    AiModule,
    AuthModule,
  ],
  controllers: [RegulationsController],
  providers: [
    RegulationsService,
    ScraperService,
    NormalizationService,
    TelemetryService,

    // Ingestion Engine Scrapers
    EgyptCbeScraper,
    EgyptFraScraper,
    UaeTdraScraper,
    SaudiSamaScraper,
    EuGdprScraper,
    ScraperRegistry,
    ObligationExtractor,
    RegulationScheduler,
    httpClientProvider,
  ],
  exports: [
    RegulationsService,
    ScraperService,
    NormalizationService,
    ScraperRegistry,
    ObligationExtractor,
  ],
})
export class RegulationsModule {}
