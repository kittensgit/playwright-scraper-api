import type { FastifyPluginAsync } from 'fastify';
import type { BrowserManager } from '../browser/browser-manager.js';

export interface HealthRouteOptions {
  browser: BrowserManager;
}

/**
 * GET /health — liveness + readiness check.
 *
 * Returns 200 when the service can actually do its job (browser is up),
 * and 503 otherwise, so a load balancer / orchestrator can stop routing
 * traffic to an instance whose browser has crashed.
 */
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
