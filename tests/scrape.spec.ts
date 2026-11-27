import { expect, test } from '@playwright/test';
import { FIXTURES_URL } from './support/ports.js';

const productFields = {
  title: { selector: '.title' },
  price: { selector: '.price' },
  stock: { selector: '.stock' },
  link: { selector: '.details', attr: 'href' },
};

function scrapeBody(path: string, overrides: Record<string, unknown> = {}) {
  return {
    url: `${FIXTURES_URL}${path}`,
    items: { selector: '.product', fields: productFields },
    ...overrides,
  };
}

test.describe('POST /api/scrape — extraction', () => {
  test('extracts items from a static page', async ({ request }) => {
    const response = await request.post('/api/scrape', { data: scrapeBody('/static.html') });

    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json).toMatchObject({
      source: '127.0.0.1',
      url: `${FIXTURES_URL}/static.html`,
      cached: false,
      count: 3,
      scrapeTimeMs: expect.any(Number),
    });
    expect(json.items).toEqual([
      { title: 'Alpha Book', price: '£10.50', stock: 'In stock', link: '/products/alpha' },
      { title: 'Beta Book', price: '£7.99', stock: 'Out of stock', link: '/products/beta' },
      { title: 'Gamma Book', price: null, stock: 'In stock', link: '/products/gamma' },
    ]);
  });

  test('waits for content rendered by JavaScript (SPA)', async ({ request }) => {
    const response = await request.post('/api/scrape', { data: scrapeBody('/spa.html') });

    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.items).toEqual([
      { title: 'Delta Book', price: '€12.00', stock: 'In stock', link: '/products/delta' },
      { title: 'Epsilon Book', price: '€3.25', stock: 'Out of stock', link: '/products/epsilon' },
    ]);
  });

  test('reads a value from the item element itself when selector is omitted', async ({ request }) => {
    const response = await request.post('/api/scrape', {
      data: {
        url: `${FIXTURES_URL}/static.html`,
        items: { selector: '.product .details', fields: { href: { attr: 'href' } } },
      },
    });

    expect(response.status()).toBe(200);
    expect((await response.json()).items).toEqual([
      { href: '/products/alpha' },
      { href: '/products/beta' },
      { href: '/products/gamma' },
    ]);
  });

  test('respects the items limit', async ({ request }) => {
    const body = scrapeBody('/static.html');
    const response = await request.post('/api/scrape', {
      data: { ...body, items: { ...body.items, limit: 2 } },
    });

    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.count).toBe(2);
    expect(json.items.map((item: { title: string }) => item.title)).toEqual(['Alpha Book', 'Beta Book']);
  });
});

test.describe('POST /api/scrape — upstream errors', () => {
  test('returns 504 when the awaited selector never appears', async ({ request }) => {
    const response = await request.post('/api/scrape', {
      data: scrapeBody('/static.html', { waitFor: '.does-not-exist', timeoutMs: 1_000 }),
    });

    expect(response.status()).toBe(504);
    expect(await response.json()).toMatchObject({
      statusCode: 504,
      error: 'Gateway Timeout',
      message: expect.stringContaining('.does-not-exist'),
    });
  });

  test('returns 504 when the page does not load in time', async ({ request }) => {
    const response = await request.post('/api/scrape', {
      data: scrapeBody('/slow', { timeoutMs: 1_000 }),
    });

    expect(response.status()).toBe(504);
  });

  test('returns 502 when the target page responds with an error status', async ({ request }) => {
    const response = await request.post('/api/scrape', { data: scrapeBody('/missing.html') });

    expect(response.status()).toBe(502);
    expect(await response.json()).toMatchObject({
      statusCode: 502,
      message: 'Target page responded with HTTP 404',
    });
  });

  test('returns 502 when the target host is unreachable', async ({ request }) => {
    const response = await request.post('/api/scrape', {
      data: { ...scrapeBody('/static.html'), url: 'http://127.0.0.1:1/' },
    });

    expect(response.status()).toBe(502);
    expect(await response.json()).toMatchObject({
      statusCode: 502,
      message: 'Target page could not be loaded',
    });
  });
});
