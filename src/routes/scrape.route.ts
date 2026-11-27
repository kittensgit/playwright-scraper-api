import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ScrapeRequestSchema } from '../schemas/scrape.schema.js';
import type { ScrapeService } from '../services/scrape.service.js';

export interface ScrapeRouteOptions {
  scraper: ScrapeService;
}

export const scrapeRoute: FastifyPluginAsyncZod<ScrapeRouteOptions> = async (app, { scraper }) => {
  app.post('/api/scrape', { schema: { body: ScrapeRequestSchema } }, async (request) => {
    return scraper.scrape(request.body);
  });
};
