import type { BrowserManager } from '../browser/browser-manager.js';
import { cacheKey } from '../cache/cache-key.js';
import type { TtlCache } from '../cache/ttl-cache.js';
import type { ConcurrencyLimiter } from '../concurrency/concurrency-limiter.js';
import { TooManyRequestsError } from '../errors.js';
import type { ScrapeRequest, ScrapeResponse } from '../schemas/scrape.schema.js';
import { normalizeItems } from '../scraper/normalize.js';
import { scrapePage } from '../scraper/scrape-page.js';
import { assertPublicUrl } from '../security/network-guard.js';
import { validateItems } from '../scraper/validate-items.js';

export type CacheStatus = 'HIT' | 'MISS' | 'BYPASS';

export interface ScrapeOutcome {
  response: ScrapeResponse;
  cacheStatus: CacheStatus;
}

export interface ScrapeServiceDeps {
  browser: BrowserManager;
  cache: TtlCache<ScrapeResponse>;
  limiter: ConcurrencyLimiter;
  retryAfterSeconds: number;
  allowPrivateNetworks: boolean;
}

export class ScrapeService {
  private readonly inFlight = new Map<string, Promise<ScrapeResponse>>();

  constructor(private readonly deps: ScrapeServiceDeps) {}

  async scrape(request: ScrapeRequest): Promise<ScrapeOutcome> {
    const key = cacheKey(request);

    if (!request.fresh) {
      const cached = this.deps.cache.get(key);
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
        this.deps.cache.set(key, response);
        return response;
      })
      .finally(() => this.inFlight.delete(key));

    this.inFlight.set(key, promise);
    return promise;
  }

  private async runScrape(request: ScrapeRequest): Promise<ScrapeResponse> {
    const { browser, limiter, retryAfterSeconds, allowPrivateNetworks } = this.deps;

    if (!allowPrivateNetworks) {
      await assertPublicUrl(request.url);
    }

    const release = limiter.tryAcquire();
    if (!release) {
      throw new TooManyRequestsError(
        `All ${limiter.maxConcurrent} browser slots are busy, try again later`,
        retryAfterSeconds,
      );
    }

    try {
      const startedAt = performance.now();
      const { fields } = request.items;

      const rawItems = await browser.withPage((page) => scrapePage(page, request, { allowPrivateNetworks }));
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
    } finally {
      release();
    }
  }
}
