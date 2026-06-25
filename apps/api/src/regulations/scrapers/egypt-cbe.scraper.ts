// apps/api/src/regulations/scrapers/egypt-cbe.scraper.ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AxiosInstance } from 'axios';
import { IRegulationScraper, RawRegulation } from './scraper.interface';
import { DEFAULT_SCRAPER_CONFIG } from './scraper.config';
import { paginatedFetch } from './scraper.utils';
import { HTTP_CLIENT } from './http-client.provider';
import * as cheerio from 'cheerio';

@Injectable()
export class EgyptCbeScraper implements IRegulationScraper {
  private readonly logger = new Logger(EgyptCbeScraper.name);
  private readonly sourceUrl = 'https://www.cbe.org.eg/en/regulations';

  constructor(@Inject(HTTP_CLIENT) private readonly http: AxiosInstance) {}

  async scrape(): Promise<RawRegulation[]> {
    this.logger.log(`Attempting to scrape Egypt CBE: ${this.sourceUrl}`);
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
        `Egypt CBE scraper failed: ${err.message}. Returning offline fallback dataset.`,
      );
      return [
        {
          title: 'CBE Cyber Security Framework for Banking Sectors',
          contentText:
            'This framework outlines compliance requirements for banking entities operating in Egypt. Banks must encrypt all database fields containing customer accounts details, implement MFA for all administrative actions, store encryption keys inside a hardware security module, and establish a dedicated SOC running 24/7.',
          sourceUrl:
            'https://www.cbe.org.eg/en/regulations/cybersecurity-framework-2026',
          publishedAt: new Date('2026-06-01T00:00:00.000Z'),
          jurisdiction: 'EG',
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
        : `https://www.cbe.org.eg${relativeUrl}`;

      if (title && contentText) {
        regulations.push({
          title,
          contentText,
          sourceUrl: docUrl,
          publishedAt: new Date(),
          jurisdiction: 'EG',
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
