// apps/api/src/regulations/scrapers/scraper.config.ts
export interface ScraperConfig {
  maxPages: number;
  delayBetweenRequestsMs: number;
  requestTimeoutMs: number;
}

export const DEFAULT_SCRAPER_CONFIG: ScraperConfig = {
  maxPages: 20,
  delayBetweenRequestsMs: 1500,
  requestTimeoutMs: 15000,
};
