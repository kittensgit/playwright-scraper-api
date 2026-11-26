import { expect, test } from '@playwright/test';

test.describe('GET /health', () => {
  test('reports ok and a ready browser', async ({ request }) => {
    const response = await request.get('/health');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      status: 'ok',
      browserReady: true,
      uptimeSeconds: expect.any(Number),
    });
  });
});

test.describe('POST /api/scrape — request validation', () => {
  /** A minimal valid request; each negative case breaks exactly one thing in it. */
  function validBody() {
    return {
      url: 'https://books.toscrape.com/',
      items: {
        selector: 'article.product_pod',
        fields: {
          title: { selector: 'h3 a', attr: 'title' },
          price: { selector: '.price_color', type: 'price' },
          inStock: { selector: '.availability', type: 'boolean', match: 'In stock' },
        },
      },
    };
  }

  test('accepts a valid request', async ({ request }) => {
    const response = await request.post('/api/scrape', { data: validBody() });

    // The engine is not implemented yet — but validation must let the request through.
    expect(response.status()).toBe(501);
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
      body: (() => {
        const body = validBody();
        body.items.fields.price.type = 'currency';
        return body;
      })(),
      path: 'items.fields.price.type',
    },
    {
      name: '"match" on a non-boolean field',
      body: (() => {
        const body = validBody();
        Object.assign(body.items.fields.title, { match: 'x' });
        return body;
      })(),
      path: 'items.fields.title.match',
    },
    {
      name: 'typo in a field spec key',
      body: (() => {
        const body = validBody();
        body.items.fields = { title: { selecter: 'h3 a' } } as never;
        return body;
      })(),
      path: 'items.fields.title.selector',
    },
    {
      name: 'no fields at all',
      body: (() => {
        const body = validBody();
        body.items.fields = {} as never;
        return body;
      })(),
      path: 'items.fields',
    },
    {
      name: 'timeout above 15s',
      body: { ...validBody(), timeoutMs: 60_000 },
      path: 'timeoutMs',
    },
  ];

  for (const { name, body, path } of invalidCases) {
    test(`rejects ${name} with 400`, async ({ request }) => {
      const response = await request.post('/api/scrape', { data: body });

      expect(response.status()).toBe(400);
      const json = await response.json();
      expect(json).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      expect(json.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path })]),
      );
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
