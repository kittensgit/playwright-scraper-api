import { createHash } from 'node:crypto';
import type { ScrapeRequest } from '../schemas/scrape.schema.js';

export function cacheKey(request: ScrapeRequest): string {
  const { fresh: _fresh, timeoutMs: _timeoutMs, ...relevant } = request;
  const normalized = { ...relevant, url: new URL(request.url).href };
  return createHash('sha256').update(stableStringify(normalized)).digest('hex');
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }

  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const parts = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
    return `{${parts.join(',')}}`;
  }

  return JSON.stringify(value);
}
