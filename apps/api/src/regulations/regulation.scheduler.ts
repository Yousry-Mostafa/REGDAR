import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { RegulationsService } from './regulations.service';

@Injectable()
export class RegulationScheduler {
  private readonly logger = new Logger(RegulationScheduler.name);

  constructor(private readonly regulationsService: RegulationsService) {}

  // 6-hourly scraper cron
  @Cron('0 */6 * * *')
  async handleScraperCron() {
    this.logger.log('Starting 6-hourly regulation scraping cron...');
    await this.regulationsService.runScrapingJob();
  }

  // 9:00 AM daily impact mapping cron
  @Cron('0 9 * * *')
  async handleImpactMappingCron() {
    this.logger.log('Starting 9:00 AM daily impact mapping cron...');
    await this.regulationsService.runDailyImpactMapping();
  }
}
