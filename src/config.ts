import { z } from 'zod';

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  CACHE_TTL_MS: z.coerce.number().int().min(0).default(60_000),
  CACHE_MAX_ENTRIES: z.coerce.number().int().min(1).default(500),
  MAX_CONCURRENT_PAGES: z.coerce.number().int().min(1).max(10).default(2),
  RETRY_AFTER_SECONDS: z.coerce.number().int().min(1).default(5),
  ALLOW_PRIVATE_NETWORKS: z.stringbool().default(false),
  BOOKS_BASE_URL: z.url({ protocol: /^https?$/ }).default('https://books.toscrape.com'),
});

export type Config = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
