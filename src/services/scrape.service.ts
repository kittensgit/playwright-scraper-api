import type { BrowserManager } from '../browser/browser-manager.js';
import type { ScrapeRequest } from '../schemas/scrape.schema.js';
import { scrapePage, type RawItem } from '../scraper/scrape-page.js';

export interface ScrapeResult {
  source: string;
  url: string;
  cached: boolean;
  scrapeTimeMs: number;
  count: number;
  items: RawItem[];
}

export class ScrapeService {
  constructor(private readonly browser: BrowserManager) {}

  async scrape(request: ScrapeRequest): Promise<ScrapeResult> {
    const startedAt = performance.now();
    const items = await this.browser.withPage((page) => scrapePage(page, request));

    return {
      source: new URL(request.url).hostname,
      url: request.url,
      cached: false,
      scrapeTimeMs: Math.round(performance.now() - startedAt),
      count: items.length,
      items,
    };
  }
}
