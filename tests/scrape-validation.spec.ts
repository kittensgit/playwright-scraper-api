import { expect, test } from '@playwright/test';
import { FIXTURES_URL } from './support/ports.js';

function validBody() {
  return {
    url: `${FIXTURES_URL}/static.html`,
    items: {
      selector: '.product',
      fields: {
        title: { selector: '.title' } as Record<string, unknown>,
        price: { selector: '.price', type: 'price', optional: true },
        inStock: { selector: '.stock', type: 'boolean', match: 'In stock' },
      },
    },
  };
}

function withChange(change: (body: ReturnType<typeof validBody>) => void) {
  const body = validBody();
  change(body);
  return body;
}

test.describe('POST /api/scrape — request validation', () => {
  test('accepts a valid request', async ({ request }) => {
    const response = await request.post('/api/scrape', { data: validBody() });

    expect(response.status()).toBe(200);
  });

  const invalidCases: { name: string; body: unknown; path: string }[] = [
    {
      name: 'missing url',
      body: { ...validBody(), url: undefined },
      path: 'url',
    },
    {
      name: 'non-http url',
      body: { ...validBody(), url: 'file:///etc/passwd' },
      path: 'url',
    },
    {
      name: 'unknown field type',
      body: withChange((b) => (b.items.fields.price.type = 'currency')),
      path: 'items.fields.price.type',
    },
    {
      name: '"match" on a non-boolean field',
      body: withChange((b) => (b.items.fields.title.match = 'x')),
      path: 'items.fields.title.match',
    },
    {
      name: 'typo in a field spec key',
      body: withChange((b) => (b.items.fields.title = { selecter: '.title' })),
      path: 'items.fields.title',
    },
    {
      name: 'no fields at all',
      body: withChange((b) => (b.items.fields = {} as never)),
      path: 'items.fields',
    },
    {
      name: 'timeout above 15s',
      body: { ...validBody(), timeoutMs: 60_000 },
      path: 'timeoutMs',
    },
    {
      name: 'syntactically invalid CSS selector',
      body: withChange((b) => (b.items.fields.title.selector = 'h2[')),
      path: 'items.fields.title.selector',
    },
  ];

  for (const { name, body, path } of invalidCases) {
    test(`rejects ${name} with 400`, async ({ request }) => {
      const response = await request.post('/api/scrape', { data: body });

      expect(response.status()).toBe(400);
      const json = await response.json();
      expect(json).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      expect(json.details).toEqual(expect.arrayContaining([expect.objectContaining({ path })]));
    });
  }

  test('rejects malformed JSON with 400', async ({ request }) => {
    const response = await request.post('/api/scrape', {
      headers: { 'content-type': 'application/json' },
      data: '{"url": ',
    });

    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ statusCode: 400, error: 'Bad Request' });
  });
});
