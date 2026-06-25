export interface RawRegulation {
  title: string;
  contentText: string;
  sourceUrl: string;
  publishedAt: Date;
  jurisdiction: string;
}

export interface IRegulationScraper {
  scrape(): Promise<RawRegulation[]>;
}

export interface ScraperConfig {
  maxPages: number;
  delayBetweenRequests: number;
  requestTimeoutMs: number;
}

export const DEFAULT_SCRAPER_CONFIG: ScraperConfig = {
  maxPages: 20,
  delayBetweenRequests: 1500,
  requestTimeoutMs: 15000,
};
