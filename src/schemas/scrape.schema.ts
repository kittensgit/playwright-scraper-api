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

export const FieldTypeSchema = z.enum(['string', 'number', 'boolean', 'price']);

export const FieldSpecSchema = z
  .strictObject({
    selector: CssSelector.optional(),
    attr: z.string().trim().min(1).max(100).optional(),
    type: FieldTypeSchema.default('string'),
    match: z.string().min(1).max(200).optional(),
    optional: z.boolean().default(false),
  })
  .refine((field) => field.match === undefined || field.type === 'boolean', {
    message: '"match" is only allowed for fields with type "boolean"',
    path: ['match'],
  });

const FieldName = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/, 'Field name must contain only letters, digits and "_"');

export const ScrapeRequestSchema = z.strictObject({
  url: z.url({ protocol: /^https?$/, error: 'Must be a valid http(s) URL' }),

  items: z.strictObject({
    selector: CssSelector,
    fields: z
      .record(FieldName, FieldSpecSchema)
      .refine((fields) => {
        const count = Object.keys(fields).length;
        return count >= 1 && count <= LIMITS.maxFields;
      }, `Provide between 1 and ${LIMITS.maxFields} fields`),
    limit: z.number().int().min(1).max(LIMITS.maxItems).default(LIMITS.maxItems),
  }),

  waitFor: CssSelector.optional(),

  timeoutMs: z
    .number()
    .int()
    .min(LIMITS.minTimeoutMs)
    .max(LIMITS.maxTimeoutMs)
    .default(LIMITS.maxTimeoutMs),

  fresh: z.boolean().default(false),
});

export const PriceSchema = z.object({
  amount: z.number(),
  currency: z.string().length(3).nullable(),
});

export const ItemValueSchema = z.union([z.string(), z.number(), z.boolean(), PriceSchema, z.null()]);

export const ScrapeResponseSchema = z.object({
  source: z.string(),
  url: z.string(),
  cached: z.boolean(),
  scrapedAt: z.string(),
  scrapeTimeMs: z.number(),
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
