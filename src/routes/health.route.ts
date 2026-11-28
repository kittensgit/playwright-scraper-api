import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { BrowserManager } from '../browser/browser-manager.js';
import { HealthResponseSchema } from '../schemas/common.schema.js';

export interface HealthRouteOptions {
  browser: BrowserManager;
}

export const healthRoute: FastifyPluginAsyncZod<HealthRouteOptions> = async (app, { browser }) => {
  app.get(
    '/health',
    {
      schema: {
        tags: ['service'],
        summary: 'Liveness and readiness check',
        description: 'Returns 200 when the browser is ready to scrape, 503 otherwise.',
        response: { 200: HealthResponseSchema, 503: HealthResponseSchema },
      },
    },
    async (_request, reply) => {
      const browserReady = browser.isReady();

      return reply.code(browserReady ? 200 : 503).send({
        status: browserReady ? 'ok' : 'degraded',
        browserReady,
        uptimeSeconds: Math.floor(process.uptime()),
      });
    },
  );
};
