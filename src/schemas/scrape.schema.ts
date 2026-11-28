import { z } from 'zod';

export const LIMITS = {
  maxTimeoutMs: 15_000,
  minTimeoutMs: 1_000,
  maxFields: 20,
  maxItems: 100,
} as const;

const CssSelector = z
  .string()
  .trim()
  .min(1, 'Selector must not be empty')
  .max(500, 'Selector is too long');

export const FieldTypeSchema = z
  .enum(['string', 'number', 'boolean', 'price'])
  .describe(
    'string: trimmed text. number: "1,299.50" -> 1299.5. price: "£51.77" -> { amount, currency }. ' +
      'boolean: element exists, or its text contains `match`.',
  );

export const FieldSpecSchema = z
  .strictObject({
    selector: CssSelector.optional().describe(
      'CSS selector relative to the item element. Omit to read from the item element itself.',
    ),
    attr: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe('Read this attribute instead of the text content (e.g. "href", "title").'),
    type: FieldTypeSchema.default('string'),
    match: z
      .string()
      .min(1)
      .max(200)
      .optional()
      .describe('Boolean fields only: true when the text contains this substring (case-insensitive).'),
    optional: z
      .boolean()
      .default(false)
      .describe('If false (default), a missing or unparsable value fails the request with 502.'),
  })
  .refine((field) => field.match === undefined || field.type === 'boolean', {
    message: '"match" is only allowed for fields with type "boolean"',
    path: ['match'],
  });

const FieldName = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/, 'Field name must contain only letters, digits and "_"');

export const ScrapeRequestSchema = z
  .strictObject({
    url: z
      .url({ protocol: /^https?$/, error: 'Must be a valid http(s) URL' })
      .describe('Page to open. Must resolve to a public internet address.'),

    items: z
      .strictObject({
        selector: CssSelector.describe('Every element matching this selector becomes one item.'),
        fields: z
          .record(FieldName, FieldSpecSchema)
          .refine((fields) => {
            const count = Object.keys(fields).length;
            return count >= 1 && count <= LIMITS.maxFields;
          }, `Provide between 1 and ${LIMITS.maxFields} fields`)
          .describe(`Output field name -> how to extract it (1-${LIMITS.maxFields} fields).`),
        limit: z
          .number()
          .int()
          .min(1)
          .max(LIMITS.maxItems)
          .default(LIMITS.maxItems)
          .describe('Maximum number of items to return.'),
      })
      .describe('What to extract from the page.'),

    waitFor: CssSelector.optional().describe(
      'Selector to wait for before extracting. Defaults to items.selector.',
    ),

    timeoutMs: z
      .number()
      .int()
      .min(LIMITS.minTimeoutMs)
      .max(LIMITS.maxTimeoutMs)
      .default(LIMITS.maxTimeoutMs)
      .describe('Total time budget for loading the page and waiting for content.'),

    fresh: z.boolean().default(false).describe('Skip the cache and scrape again.'),
  })
  .meta({
    examples: [
      {
        url: 'https://books.toscrape.com/catalogue/page-1.html',
        items: {
          selector: 'article.product_pod',
          limit: 5,
          fields: {
            title: { selector: 'h3 a', attr: 'title' },
            price: { selector: '.price_color', type: 'price' },
            inStock: { selector: '.availability', type: 'boolean', match: 'In stock' },
          },
        },
      },
    ],
  });

export const PriceSchema = z.object({
  amount: z.number(),
  currency: z.string().length(3).nullable().describe('ISO 4217 code, or null if not detected.'),
});

export const ItemValueSchema = z.union([z.string(), z.number(), z.boolean(), PriceSchema, z.null()]);

export const ScrapeResponseSchema = z.object({
  source: z.string().describe('Hostname of the scraped page.'),
  url: z.string(),
  cached: z.boolean().describe('True when served from the in-memory cache.'),
  scrapedAt: z.string().describe('When the data was actually scraped (ISO 8601).'),
  scrapeTimeMs: z.number().describe('How long the original scrape took.'),
  count: z.number(),
  items: z.array(z.record(z.string(), ItemValueSchema)),
});

export type FieldType = z.infer<typeof FieldTypeSchema>;
export type FieldSpec = z.infer<typeof FieldSpecSchema>;
export type ScrapeRequest = z.infer<typeof ScrapeRequestSchema>;
export type Price = z.infer<typeof PriceSchema>;
export type ItemValue = z.infer<typeof ItemValueSchema>;
export type Item = Record<string, ItemValue>;
export type ScrapeResponse = z.infer<typeof ScrapeResponseSchema>;
