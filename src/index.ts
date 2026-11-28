import { buildApp } from './app.js';
import { BrowserManager } from './browser/browser-manager.js';
import { TtlCache } from './cache/ttl-cache.js';
import { loadConfig } from './config.js';
import type { ScrapeResponse } from './schemas/scrape.schema.js';
import { ScrapeService } from './services/scrape.service.js';

const config = loadConfig();

const browser = new BrowserManager();
await browser.start();

const cache = new TtlCache<ScrapeResponse>({
  ttlMs: config.CACHE_TTL_MS,
  maxEntries: config.CACHE_MAX_ENTRIES,
});
const scraper = new ScrapeService(browser, cache);
const app = buildApp({ browser, scraper }, config);

try {
  await app.listen({ port: config.PORT, host: config.HOST });
} catch (err) {
  app.log.error(err, 'failed to start server');
  await browser.stop();
  process.exit(1);
}

let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, 'shutting down');

  try {
    await app.close();
    await browser.stop();
    process.exit(0);
  } catch (err) {
    app.log.error(err, 'error during shutdown');
    process.exit(1);
  }
}

process.on('SIGINT', (signal) => void shutdown(signal));
process.on('SIGTERM', (signal) => void shutdown(signal));
