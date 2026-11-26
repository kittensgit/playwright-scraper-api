import { z } from 'zod';

/** Hard limits that protect the service from oversized / abusive requests. */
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

/**
 * How a raw string taken from the page is turned into a value:
 * - string  — trimmed text as is
 * - number  — "1,299.50" → 1299.5
 * - boolean — element exists, or (with `match`) its text contains `match`
 * - price   — "£51.77" → { amount: 51.77, currency: "GBP" }
 */
export const FieldTypeSchema = z.enum(['string', 'number', 'boolean', 'price']);

export const FieldSpecSchema = z
  .strictObject({
    /** CSS selector, relative to the item element. */
    selector: CssSelector,
    /** Read this attribute instead of the element's text (e.g. "href", "title"). */
    attr: z.string().trim().min(1).max(100).optional(),
    type: FieldTypeSchema.default('string'),
    /** For boolean fields: true when the text contains this substring. */
    match: z.string().min(1).max(200).optional(),
  })
  .refine((field) => field.match === undefined || field.type === 'boolean', {
    message: '"match" is only allowed for fields with type "boolean"',
    path: ['match'],
  });

const FieldName = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/, 'Field name must contain only letters, digits and "_"');

export const ScrapeRequestSchema = z.strictObject({
  /** Page to open. Only http(s) — no file:, javascript:, ftp: etc. */
  url: z.url({ protocol: /^https?$/, error: 'Must be a valid http(s) URL' }),

  /** What to extract: every element matching `selector` becomes one item. */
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

  /** Selector to wait for before extracting (defaults to items.selector). */
  waitFor: CssSelector.optional(),

  timeoutMs: z
    .number()
    .int()
    .min(LIMITS.minTimeoutMs)
    .max(LIMITS.maxTimeoutMs)
    .default(LIMITS.maxTimeoutMs),

  /** Skip the cache and scrape again. */
  fresh: z.boolean().default(false),
});

export type FieldType = z.infer<typeof FieldTypeSchema>;
export type FieldSpec = z.infer<typeof FieldSpecSchema>;
export type ScrapeRequest = z.infer<typeof ScrapeRequestSchema>;
