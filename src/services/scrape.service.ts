import type { BrowserManager } from '../browser/browser-manager.js';
import type { ScrapeRequest, ScrapeResponse } from '../schemas/scrape.schema.js';
import { normalizeItems } from '../scraper/normalize.js';
import { scrapePage } from '../scraper/scrape-page.js';
import { validateItems } from '../scraper/validate-items.js';

export class ScrapeService {
  constructor(private readonly browser: BrowserManager) {}

  async scrape(request: ScrapeRequest): Promise<ScrapeResponse> {
    const startedAt = performance.now();
    const { fields } = request.items;

    const rawItems = await this.browser.withPage((page) => scrapePage(page, request));
    const items = validateItems(normalizeItems(rawItems, fields), rawItems, fields);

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
