import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ScrapeRequestSchema } from '../schemas/scrape.schema.js';

/**
 * POST /api/scrape — universal scraping endpoint.
 *
 * Fastify validates the body against ScrapeRequestSchema BEFORE the handler
 * runs, so inside the handler `request.body` is already checked and fully typed.
 */
export const scrapeRoute: FastifyPluginAsyncZod = async (app) => {
  app.post('/api/scrape', { schema: { body: ScrapeRequestSchema } }, async (request, reply) => {
    request.log.info({ url: request.body.url }, 'scrape request accepted');

    // Placeholder until the scraping engine is implemented (next step).
    return reply.code(501).send({
      statusCode: 501,
      error: 'Not Implemented',
      message: 'Scraping engine is not implemented yet',
    });
  });
};
