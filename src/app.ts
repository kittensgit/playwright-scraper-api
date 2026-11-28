import { createRequire } from 'node:module';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance } from 'fastify';
import { jsonSchemaTransform, serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { BrowserManager } from './browser/browser-manager.js';
import type { Config } from './config.js';
import { errorHandler } from './error-handler.js';
import { booksRoute } from './routes/books.route.js';
import { healthRoute } from './routes/health.route.js';
import { scrapeRoute } from './routes/scrape.route.js';
import type { ScrapeService } from './services/scrape.service.js';

const { version } = createRequire(import.meta.url)('../package.json') as { version: string };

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

  app.register(fastifySwagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Playwright Scraper API',
        version,
        description:
          'Scrapes dynamic (JS-rendered) web pages with a headless browser, ' +
          'normalizes and validates the extracted data, and returns structured JSON.',
      },
      tags: [
        { name: 'scraping', description: 'Universal scraping engine' },
        { name: 'presets', description: 'Ready-made endpoints built on the engine' },
        { name: 'service', description: 'Operational endpoints' },
      ],
    },
    transform: jsonSchemaTransform,
  });
  app.register(fastifySwaggerUi, { routePrefix: '/docs' });

  app.register(healthRoute, { browser: deps.browser });
  app.register(scrapeRoute, { scraper: deps.scraper });
  app.register(booksRoute, { scraper: deps.scraper, baseUrl: config.BOOKS_BASE_URL });

  return app;
}
