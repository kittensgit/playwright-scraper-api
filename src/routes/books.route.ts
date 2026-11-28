import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { BooksQuerySchema, BooksResponseSchema, buildBooksRequest } from '../presets/books.preset.js';
import type { ScrapeService } from '../services/scrape.service.js';

export interface BooksRouteOptions {
  scraper: ScrapeService;
  baseUrl: string;
}

export const booksRoute: FastifyPluginAsyncZod<BooksRouteOptions> = async (app, { scraper, baseUrl }) => {
  app.get(
    '/api/books',
    { schema: { querystring: BooksQuerySchema, response: { 200: BooksResponseSchema } } },
    async (request, reply) => {
      const { response, cacheStatus } = await scraper.scrape(buildBooksRequest(baseUrl, request.query));
      reply.header('X-Cache', cacheStatus);
      return { ...response, page: request.query.page };
    },
  );
};
