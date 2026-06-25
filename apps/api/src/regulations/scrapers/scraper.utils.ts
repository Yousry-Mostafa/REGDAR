// apps/api/src/regulations/scrapers/scraper.utils.ts
import { ScraperConfig } from './scraper.config';

export async function paginatedFetch<T>(
  fetchPage: (page: number) => Promise<T[]>,
  config: ScraperConfig,
): Promise<T[]> {
  const results: T[] = [];

  for (let page = 1; page <= config.maxPages; page++) {
    let items: T[] = [];

    try {
      items = await fetchPage(page);
    } catch (error: any) {
      console.error(`[paginatedFetch] Page ${page} failed:`, error.message);
      break; // stop on error, return what we have
    }

    if (items.length === 0) break;

    results.push(...items);

    if (page < config.maxPages && items.length > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, config.delayBetweenRequestsMs),
      );
    }
  }

  return results;
}
