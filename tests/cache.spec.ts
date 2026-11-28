import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { FIXTURES_URL } from './support/ports.js';

function uniqueBody(overrides: Record<string, unknown> = {}) {
  return {
    url: `${FIXTURES_URL}/static.html?run=${randomUUID()}`,
    items: { selector: '.product', fields: { title: { selector: '.title' } } },
    ...overrides,
  };
}

async function post(request: APIRequestContext, data: unknown) {
  const response = await request.post('/api/scrape', { data });
  return { response, json: await response.json(), serverMs: serverTiming(response.headers()) };
}

function serverTiming(headers: Record<string, string>): number {
  const match = headers['server-timing']?.match(/dur=([\d.]+)/);
  if (!match?.[1]) throw new Error('Server-Timing header is missing');
  return Number(match[1]);
}

test.describe('POST /api/scrape — caching', () => {
  test('serves a repeated request from the cache', async ({ request }) => {
    const body = uniqueBody();

    const first = await post(request, body);
    expect(first.response.status()).toBe(200);
    expect(first.response.headers()['x-cache']).toBe('MISS');
    expect(first.json.cached).toBe(false);

    const second = await post(request, body);
    expect(second.response.status()).toBe(200);
    expect(second.response.headers()['x-cache']).toBe('HIT');
    expect(second.json.cached).toBe(true);
    expect(second.json.items).toEqual(first.json.items);
    expect(second.json.scrapedAt).toBe(first.json.scrapedAt);
    expect(second.serverMs).toBeLessThan(20);
    expect(first.serverMs).toBeGreaterThan(second.serverMs);
  });

  test('fresh: true bypasses the cache and refreshes it', async ({ request }) => {
    const body = uniqueBody();
    const first = await post(request, body);

    const refreshed = await post(request, { ...body, fresh: true });
    expect(refreshed.response.headers()['x-cache']).toBe('BYPASS');
    expect(refreshed.json.cached).toBe(false);
    expect(refreshed.json.scrapedAt).not.toBe(first.json.scrapedAt);

    const afterRefresh = await post(request, body);
    expect(afterRefresh.response.headers()['x-cache']).toBe('HIT');
    expect(afterRefresh.json.scrapedAt).toBe(refreshed.json.scrapedAt);
  });

  test('different extraction parameters are cached separately', async ({ request }) => {
    const body = uniqueBody();
    await post(request, body);

    const limited = await post(request, { ...body, items: { ...body.items, limit: 1 } });
    expect(limited.response.headers()['x-cache']).toBe('MISS');
    expect(limited.json.count).toBe(1);
  });

  test('errors are not cached', async ({ request }) => {
    const body = uniqueBody({ url: `${FIXTURES_URL}/missing.html?run=${randomUUID()}` });

    const first = await post(request, body);
    const second = await post(request, body);

    expect(first.response.status()).toBe(502);
    expect(second.response.status()).toBe(502);
    expect(second.response.headers()['x-cache']).toBeUndefined();
  });

  test('identical concurrent requests share a single scrape', async ({ request }) => {
    const body = uniqueBody();

    const [a, b] = await Promise.all([post(request, body), post(request, body)]);

    expect(a.response.status()).toBe(200);
    expect(b.response.status()).toBe(200);
    expect(a.json.scrapedAt).toBe(b.json.scrapedAt);
  });
});
