import { expect, test } from '@playwright/test';
import { FIXTURES_URL } from './support/ports.js';

test.describe('GET /api/books', () => {
  test('returns the first page by default', async ({ request }) => {
    const response = await request.get('/api/books?fresh=true');

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      source: '127.0.0.1',
      url: `${FIXTURES_URL}/books/catalogue/page-1.html`,
      page: 1,
      count: 3,
      items: [
        { title: 'A Light in the Attic', price: { amount: 51.77, currency: 'GBP' }, inStock: true },
        { title: 'Tipping the Velvet', price: { amount: 53.74, currency: 'GBP' }, inStock: true },
        { title: 'Soumission', price: { amount: 50.1, currency: 'GBP' }, inStock: true },
      ],
    });
  });

  test('returns the requested page', async ({ request }) => {
    const response = await request.get('/api/books?page=2&fresh=true');

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      page: 2,
      count: 2,
      items: [
        { title: 'In Her Wake', price: { amount: 12.84, currency: 'GBP' }, inStock: true },
        { title: 'How Music Works', price: { amount: 37.32, currency: 'GBP' }, inStock: false },
      ],
    });
  });

  test('fresh=true bypasses the cache, fresh=false uses it', async ({ request }) => {
    const bypass = await request.get('/api/books?page=1&fresh=true');
    expect(bypass.headers()['x-cache']).toBe('BYPASS');

    const cached = await request.get('/api/books?page=1&fresh=false');
    expect(cached.headers()['x-cache']).toBe('HIT');
    expect((await cached.json()).cached).toBe(true);
  });

  for (const query of ['page=-5', 'page=0', 'page=51', 'page=abc', 'page=1.5', 'fresh=maybe', 'unknown=1']) {
    test(`rejects ?${query} with 400`, async ({ request }) => {
      const response = await request.get(`/api/books?${query}`);

      expect(response.status()).toBe(400);
      expect(await response.json()).toMatchObject({ statusCode: 400, error: 'Bad Request' });
    });
  }

  test('returns 502 for a page that does not exist on the site', async ({ request }) => {
    const response = await request.get('/api/books?page=3');

    expect(response.status()).toBe(502);
  });
});
