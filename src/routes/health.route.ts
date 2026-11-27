import type { FastifyPluginAsync } from 'fastify';
import type { BrowserManager } from '../browser/browser-manager.js';

export interface HealthRouteOptions {
  browser: BrowserManager;
}

export const healthRoute: FastifyPluginAsync<HealthRouteOptions> = async (app, { browser }) => {
  app.get('/health', async (_request, reply) => {
    const browserReady = browser.isReady();

    return reply.code(browserReady ? 200 : 503).send({
      status: browserReady ? 'ok' : 'degraded',
      browserReady,
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });
};
