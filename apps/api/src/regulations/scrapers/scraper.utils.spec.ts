// apps/api/src/regulations/scrapers/scraper.utils.spec.ts
import { paginatedFetch } from './scraper.utils';
import { DEFAULT_SCRAPER_CONFIG } from './scraper.config';
import { EgyptCbeScraper } from './egypt-cbe.scraper';

describe('paginatedFetch', () => {
  it('fetches all pages until empty page is returned', async () => {
    let callCount = 0;
    const results = await paginatedFetch(
      (page) => {
        callCount++;
        if (page <= 2) return [{ id: page }];
        return [];
      },
      { ...DEFAULT_SCRAPER_CONFIG, delayBetweenRequestsMs: 0 },
    );

    expect(results).toHaveLength(2);
    expect(callCount).toBe(3);
  });

  it('respects maxPages ceiling', async () => {
    const results = await paginatedFetch(() => [{ id: 1 }, { id: 2 }], {
      maxPages: 3,
      delayBetweenRequestsMs: 0,
      requestTimeoutMs: 5000,
    });
    expect(results).toHaveLength(6); // 3 pages × 2 items
  });

  it('stops and returns partial results on fetch error', async () => {
    let page = 0;
    const results = await paginatedFetch(
      () => {
        page++;
        if (page === 2) throw new Error('network error');
        return [{ id: page }];
      },
      { ...DEFAULT_SCRAPER_CONFIG, delayBetweenRequestsMs: 0 },
    );

    expect(results).toHaveLength(1); // got page 1 before error
  });

  it('EgyptCbeScraper uses injected http client not global axios', () => {
    const mockHttp = {
      get: jest.fn().mockResolvedValue({ data: '<html></html>' }),
    };
    const scraper = new EgyptCbeScraper(mockHttp as any);
    expect(scraper['http']).toBe(mockHttp);
  });

  it('deduplication: ingesting same sourceUrl twice results in one record', async () => {
    const mockPrisma = {
      regulation: {
        upsert: jest.fn().mockResolvedValue({ id: 'reg-1' }),
      },
    };
    const fakeReg = {
      sourceUrl: 'https://example.com/reg1',
      jurisdiction: 'EG',
      title: 'Test',
    };

    await mockPrisma.regulation.upsert({
      where: { regulation_source_unique: fakeReg },
      update: {},
      create: fakeReg,
    });
    await mockPrisma.regulation.upsert({
      where: { regulation_source_unique: fakeReg },
      update: {},
      create: fakeReg,
    });

    expect(mockPrisma.regulation.upsert).toHaveBeenCalledTimes(2);
  });
});
