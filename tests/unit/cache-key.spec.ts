import { expect, test } from '@playwright/test';
import { cacheKey } from '../../src/cache/cache-key.js';
import { ScrapeRequestSchema } from '../../src/schemas/scrape.schema.js';

function key(input: unknown) {
  return cacheKey(ScrapeRequestSchema.parse(input));
}

const base = {
  url: 'https://example.com/catalog',
  items: {
    selector: '.product',
    fields: {
      title: { selector: '.title' },
      price: { selector: '.price', type: 'price' },
    },
  },
};

test.describe('cacheKey', () => {
  test('is the same regardless of field order', () => {
    const reordered = {
      items: {
        fields: {
          price: { type: 'price', selector: '.price' },
          title: { selector: '.title' },
        },
        selector: '.product',
      },
      url: 'https://example.com/catalog',
    };

    expect(key(reordered)).toBe(key(base));
  });

  test('ignores fresh and timeoutMs', () => {
    expect(key({ ...base, fresh: true, timeoutMs: 5_000 })).toBe(key(base));
  });

  test('treats explicit defaults the same as omitted ones', () => {
    const explicit = {
      ...base,
      items: {
        ...base.items,
        limit: 100,
        fields: { ...base.items.fields, title: { selector: '.title', type: 'string', optional: false } },
      },
    };

    expect(key(explicit)).toBe(key(base));
  });

  test('normalizes the URL', () => {
    expect(key({ ...base, url: 'HTTPS://EXAMPLE.com/catalog' })).toBe(key(base));
  });

  test('differs when the result could differ', () => {
    expect(key({ ...base, url: 'https://example.com/other' })).not.toBe(key(base));
    expect(key({ ...base, waitFor: '.ready' })).not.toBe(key(base));
    expect(key({ ...base, items: { ...base.items, limit: 5 } })).not.toBe(key(base));
  });
});
