import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { BrowserManager } from './browser/browser-manager.js';
import type { Config } from './config.js';
import { errorHandler } from './error-handler.js';
import { booksRoute } from './routes/books.route.js';
import { healthRoute } from './routes/health.route.js';
import { scrapeRoute } from './routes/scrape.route.js';
import type { ScrapeService } from './services/scrape.service.js';

export interface AppDeps {
  browser: BrowserManager;
  scraper: ScrapeService;
}

export function buildApp(
  deps: AppDeps,
  config: Pick<Config, 'LOG_LEVEL' | 'BOOKS_BASE_URL'>,
): FastifyInstance {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL },
    bodyLimit: 64 * 1024,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(errorHandler);

  app.addHook('onSend', async (_request, reply) => {
    reply.header('Server-Timing', `app;dur=${reply.elapsedTime.toFixed(1)}`);
  });

  app.register(healthRoute, { browser: deps.browser });
  app.register(scrapeRoute, { scraper: deps.scraper });
  app.register(booksRoute, { scraper: deps.scraper, baseUrl: config.BOOKS_BASE_URL });

  return app;
}
