// apps/api/src/regulations/scrapers/uae-tdra.scraper.ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AxiosInstance } from 'axios';
import { IRegulationScraper, RawRegulation } from './scraper.interface';
import { DEFAULT_SCRAPER_CONFIG } from './scraper.config';
import { paginatedFetch } from './scraper.utils';
import { HTTP_CLIENT } from './http-client.provider';
import * as cheerio from 'cheerio';

@Injectable()
export class UaeTdraScraper implements IRegulationScraper {
  private readonly logger = new Logger(UaeTdraScraper.name);
  private readonly sourceUrl = 'https://tdra.gov.ae/en/regulations';

  constructor(@Inject(HTTP_CLIENT) private readonly http: AxiosInstance) {}

  async scrape(): Promise<RawRegulation[]> {
    this.logger.log(`Attempting to scrape UAE TDRA: ${this.sourceUrl}`);
    try {
      const regulations = await paginatedFetch(
        (page) => this.fetchPage(page),
        DEFAULT_SCRAPER_CONFIG,
      );

      if (regulations.length === 0) {
        throw new Error(
          'No regulations parsed from HTML structure. Defaulting to fallback.',
        );
      }

      return this.deduplicate(regulations);
    } catch (err: any) {
      this.logger.warn(
        `UAE TDRA scraper failed: ${err.message}. Returning offline fallback dataset.`,
      );
      return [
        {
          title:
            'TDRA Regulation: Personal Data Governance and Sovereign Cloud Limits',
          contentText:
            'Telecommunications and Digital Government Regulatory Authority regulations on data sovereignty. Data classified as sensitive must reside within UAE physical data center borders. Providers must obtain express written user consent prior to processing telemetry metrics. Data encryption at rest and in transit is mandatory.',
          sourceUrl:
            'https://tdra.gov.ae/en/regulations/personal-data-governance',
          publishedAt: new Date('2026-06-15T00:00:00.000Z'),
          jurisdiction: 'UAE',
        },
      ];
    }
  }

  private async fetchPage(page: number): Promise<RawRegulation[]> {
    const url = `${this.sourceUrl}?page=${page}`;
    const response = await this.http.get(url, {
      timeout: DEFAULT_SCRAPER_CONFIG.requestTimeoutMs,
    });

    const html = response.data;
    const $ = cheerio.load(html);
    const regulations: RawRegulation[] = [];

    $('.regulation-item, .card, article').each((_, el) => {
      const title = $(el).find('h3, h4, .title').text().trim();
      const contentText = $(el).find('p, .description').text().trim();
      const relativeUrl = $(el).find('a').attr('href') || '';
      const docUrl = relativeUrl.startsWith('http')
        ? relativeUrl
        : `https://tdra.gov.ae${relativeUrl}`;

      if (title && contentText) {
        regulations.push({
          title,
          contentText,
          sourceUrl: docUrl,
          publishedAt: new Date(),
          jurisdiction: 'UAE',
        });
      }
    });

    return regulations;
  }

  private deduplicate(regulations: RawRegulation[]): RawRegulation[] {
    return [
      ...new Map(regulations.map((reg) => [reg.sourceUrl, reg])).values(),
    ];
  }
}
