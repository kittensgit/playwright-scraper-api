import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { BooksQuerySchema, BooksResponseSchema, buildBooksRequest } from '../presets/books.preset.js';
import { scrapeErrorResponses } from '../schemas/common.schema.js';
import type { ScrapeService } from '../services/scrape.service.js';

export interface BooksRouteOptions {
  scraper: ScrapeService;
  baseUrl: string;
}

export const booksRoute: FastifyPluginAsyncZod<BooksRouteOptions> = async (app, { scraper, baseUrl }) => {
  app.get(
    '/api/books',
    {
      schema: {
        tags: ['presets'],
        summary: 'Books from books.toscrape.com',
        description:
          'Preset built on top of POST /api/scrape: returns title, price and availability ' +
          'for one catalogue page. Shares the cache with equivalent /api/scrape requests.',
        querystring: BooksQuerySchema,
        response: { 200: BooksResponseSchema, ...scrapeErrorResponses },
      },
    },
    async (request, reply) => {
      const { response, cacheStatus } = await scraper.scrape(buildBooksRequest(baseUrl, request.query));
      reply.header('X-Cache', cacheStatus);
      return { ...response, page: request.query.page };
    },
  );
};
