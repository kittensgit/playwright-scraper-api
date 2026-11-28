import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ScrapeRequestSchema, ScrapeResponseSchema } from '../schemas/scrape.schema.js';
import type { ScrapeService } from '../services/scrape.service.js';

export interface ScrapeRouteOptions {
  scraper: ScrapeService;
}

export const scrapeRoute: FastifyPluginAsyncZod<ScrapeRouteOptions> = async (app, { scraper }) => {
  app.post(
    '/api/scrape',
    { schema: { body: ScrapeRequestSchema, response: { 200: ScrapeResponseSchema } } },
    async (request, reply) => {
      const { response, cacheStatus } = await scraper.scrape(request.body);
      reply.header('X-Cache', cacheStatus);
      return response;
    },
  );
};
