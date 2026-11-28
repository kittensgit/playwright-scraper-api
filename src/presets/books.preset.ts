import { z } from 'zod';
import { ScrapeRequestSchema, ScrapeResponseSchema, type ScrapeRequest } from '../schemas/scrape.schema.js';

export const BOOKS_MAX_PAGE = 50;

export const BooksQuerySchema = z.strictObject({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(BOOKS_MAX_PAGE)
    .default(1)
    .describe(`Catalogue page, 1-${BOOKS_MAX_PAGE}.`),
  fresh: z.stringbool().default(false).describe('Skip the cache and scrape again.'),
});

export const BooksResponseSchema = ScrapeResponseSchema.extend({
  page: z.number(),
});

export type BooksQuery = z.infer<typeof BooksQuerySchema>;

const booksItems = {
  selector: 'article.product_pod',
  fields: {
    title: { selector: 'h3 a', attr: 'title' },
    price: { selector: '.price_color', type: 'price' },
    inStock: { selector: '.availability', type: 'boolean', match: 'In stock' },
  },
};

export function buildBooksRequest(baseUrl: string, query: BooksQuery): ScrapeRequest {
  return ScrapeRequestSchema.parse({
    url: `${baseUrl.replace(/\/+$/, '')}/catalogue/page-${query.page}.html`,
    items: booksItems,
    fresh: query.fresh,
  });
}
