import { z } from 'zod';

export const ErrorResponseSchema = z.object({
  statusCode: z.number(),
  error: z.string(),
  message: z.string(),
  details: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional()
    .describe('Per-field problems, when applicable.'),
});

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  browserReady: z.boolean(),
  uptimeSeconds: z.number(),
});

export const scrapeErrorResponses = {
  400: ErrorResponseSchema.describe('Invalid request (schema, CSS selector or non-public URL).'),
  429: ErrorResponseSchema.describe('All browser slots are busy. See the Retry-After header.'),
  502: ErrorResponseSchema.describe(
    'Target page unreachable, returned an HTTP error, or its data does not match the requested fields.',
  ),
  503: ErrorResponseSchema.describe('Browser is not available.'),
  504: ErrorResponseSchema.describe('Page did not load or content did not appear within timeoutMs.'),
};
