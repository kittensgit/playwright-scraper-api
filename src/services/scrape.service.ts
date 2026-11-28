import type { BrowserManager } from '../browser/browser-manager.js';
import { cacheKey } from '../cache/cache-key.js';
import type { TtlCache } from '../cache/ttl-cache.js';
import type { ScrapeRequest, ScrapeResponse } from '../schemas/scrape.schema.js';
import { normalizeItems } from '../scraper/normalize.js';
import { scrapePage } from '../scraper/scrape-page.js';
import { validateItems } from '../scraper/validate-items.js';

export type CacheStatus = 'HIT' | 'MISS' | 'BYPASS';

export interface ScrapeOutcome {
  response: ScrapeResponse;
  cacheStatus: CacheStatus;
}

export class ScrapeService {
  private readonly inFlight = new Map<string, Promise<ScrapeResponse>>();

  constructor(
    private readonly browser: BrowserManager,
    private readonly cache: TtlCache<ScrapeResponse>,
  ) {}

  async scrape(request: ScrapeRequest): Promise<ScrapeOutcome> {
    const key = cacheKey(request);

    if (!request.fresh) {
      const cached = this.cache.get(key);
      if (cached) {
        return { response: { ...cached, cached: true }, cacheStatus: 'HIT' };
      }
    }

    const response = await this.scrapeOnce(key, request);
    return { response, cacheStatus: request.fresh ? 'BYPASS' : 'MISS' };
  }

  private scrapeOnce(key: string, request: ScrapeRequest): Promise<ScrapeResponse> {
    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = this.runScrape(request)
      .then((response) => {
        this.cache.set(key, response);
        return response;
      })
      .finally(() => this.inFlight.delete(key));

    this.inFlight.set(key, promise);
    return promise;
  }

  private async runScrape(request: ScrapeRequest): Promise<ScrapeResponse> {
    const startedAt = performance.now();
    const { fields } = request.items;

    const rawItems = await this.browser.withPage((page) => scrapePage(page, request));
    const items = validateItems(normalizeItems(rawItems, fields), rawItems, fields);

    return {
      source: new URL(request.url).hostname,
      url: request.url,
      cached: false,
      scrapedAt: new Date().toISOString(),
      scrapeTimeMs: Math.round(performance.now() - startedAt),
      count: items.length,
      items,
    };
  }
}
