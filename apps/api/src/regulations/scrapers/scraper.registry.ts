import { Injectable, OnModuleInit } from '@nestjs/common';
import { IRegulationScraper } from './scraper.interface';
import { EgyptCbeScraper } from './egypt-cbe.scraper';
import { EgyptFraScraper } from './egypt-fra.scraper';
import { UaeTdraScraper } from './uae-tdra.scraper';
import { SaudiSamaScraper } from './saudi-sama.scraper';
import { EuGdprScraper } from './eu-gdpr.scraper';

@Injectable()
export class ScraperRegistry implements OnModuleInit {
  private scrapers = new Map<string, IRegulationScraper[]>();

  constructor(
    private readonly cbe: EgyptCbeScraper,
    private readonly fra: EgyptFraScraper,
    private readonly tdra: UaeTdraScraper,
    private readonly sama: SaudiSamaScraper,
    private readonly gdpr: EuGdprScraper,
  ) {}

  onModuleInit() {
    // Register by jurisdiction
    this.register('EG', this.cbe);
    this.register('EG', this.fra);
    this.register('UAE', this.tdra);
    this.register('SA', this.sama);
    this.register('EU', this.gdpr);
  }

  register(jurisdiction: string, scraper: IRegulationScraper) {
    if (!this.scrapers.has(jurisdiction)) {
      this.scrapers.set(jurisdiction, []);
    }
    this.scrapers.get(jurisdiction)!.push(scraper);
  }

  getScrapers(jurisdiction: string): IRegulationScraper[] {
    return this.scrapers.get(jurisdiction) || [];
  }

  getAllScrapers(): { jurisdiction: string; scraper: IRegulationScraper }[] {
    const list: { jurisdiction: string; scraper: IRegulationScraper }[] = [];
    for (const [jurisdiction, scrapers] of this.scrapers.entries()) {
      for (const scraper of scrapers) {
        list.push({ jurisdiction, scraper });
      }
    }
    return list;
  }
}
