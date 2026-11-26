import Fastify, { type FastifyInstance } from 'fastify';
import type { BrowserManager } from './browser/browser-manager.js';
import type { Config } from './config.js';
import { healthRoute } from './routes/health.route.js';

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
  });

  app.register(healthRoute, { browser: deps.browser });

  return app;
}
