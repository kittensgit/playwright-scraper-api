import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { BrowserManager } from './browser/browser-manager.js';
import type { Config } from './config.js';
import { errorHandler } from './error-handler.js';
import { healthRoute } from './routes/health.route.js';
import { scrapeRoute } from './routes/scrape.route.js';

export interface AppDeps {
  browser: BrowserManager;
}

/**
 * Builds a fully configured Fastify instance WITHOUT starting to listen.
 *
 * Keeping "build" separate from "listen" lets tests or other entry points
 * create the app with their own dependencies and without binding a port.
 */
export function buildApp(deps: AppDeps, config: Pick<Config, 'LOG_LEVEL'>): FastifyInstance {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL },
    // Our requests are small JSON specs; anything bigger is a mistake or abuse.
    bodyLimit: 64 * 1024,
  });

  // Teach Fastify to use Zod schemas for request validation and response serialization.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(errorHandler);

  app.register(healthRoute, { browser: deps.browser });
  app.register(scrapeRoute);

  return app;
}
