import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { scrapeErrorResponses } from '../schemas/common.schema.js';
import { ScrapeRequestSchema, ScrapeResponseSchema } from '../schemas/scrape.schema.js';
import type { ScrapeService } from '../services/scrape.service.js';

export interface ScrapeRouteOptions {
  scraper: ScrapeService;
}

export const scrapeRoute: FastifyPluginAsyncZod<ScrapeRouteOptions> = async (app, { scraper }) => {
  app.post(
    '/api/scrape',
    {
      schema: {
        tags: ['scraping'],
        summary: 'Scrape any page with a custom extraction spec',
        description:
          'Opens the page in an isolated browser context, waits for the content (works with JS-rendered SPAs), ' +
          'extracts one item per matching element and validates the result. ' +
          'Responses carry X-Cache (HIT | MISS | BYPASS) and Server-Timing headers.',
        body: ScrapeRequestSchema,
        response: { 200: ScrapeResponseSchema, ...scrapeErrorResponses },
      },
    },
    async (request, reply) => {
      const { response, cacheStatus } = await scraper.scrape(request.body);
      reply.header('X-Cache', cacheStatus);
      return response;
    },
  );
};
