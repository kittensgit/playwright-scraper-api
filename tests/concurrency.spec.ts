import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { FIXTURES_URL } from './support/ports.js';

const MAX_CONCURRENT_PAGES = 2;

function body(path: string) {
  return {
    url: `${FIXTURES_URL}${path}${path.includes('?') ? '&' : '?'}run=${randomUUID()}`,
    items: { selector: '.product', fields: { title: { selector: '.title' } } },
  };
}

function slowBody() {
  return body('/delayed/static.html?ms=1500');
}

function scrape(request: APIRequestContext, data: unknown) {
  return request.post('/api/scrape', { data });
}

test.describe('POST /api/scrape — concurrency limit', () => {
  test('rejects requests beyond the limit with 429 and Retry-After', async ({ request }) => {
    const responses = await Promise.all(
      Array.from({ length: MAX_CONCURRENT_PAGES + 1 }, () => scrape(request, slowBody())),
    );

    const statuses = responses.map((r) => r.status()).sort();
    expect(statuses).toEqual([200, 200, 429]);

    const rejected = responses.find((r) => r.status() === 429);
    expect(Number(rejected?.headers()['retry-after'])).toBeGreaterThan(0);
    expect(await rejected?.json()).toMatchObject({
      statusCode: 429,
      error: 'Too Many Requests',
    });
  });

  test('frees slots once requests complete', async ({ request }) => {
    await Promise.all(
      Array.from({ length: MAX_CONCURRENT_PAGES + 1 }, () => scrape(request, slowBody())),
    );

    const after = await scrape(request, body('/static.html'));
    expect(after.status()).toBe(200);
  });

  test('frees slots when scraping fails', async ({ request }) => {
    const failures = await Promise.all(
      Array.from({ length: MAX_CONCURRENT_PAGES }, () => scrape(request, body('/missing.html'))),
    );
    expect(failures.map((r) => r.status())).toEqual([502, 502]);

    const after = await scrape(request, body('/static.html'));
    expect(after.status()).toBe(200);
  });

  test('cache hits are served even when all slots are busy', async ({ request }) => {
    const cachedBody = body('/static.html');
    expect((await scrape(request, cachedBody)).status()).toBe(200);

    const busy = Array.from({ length: MAX_CONCURRENT_PAGES }, () => scrape(request, slowBody()));
    await new Promise((resolve) => setTimeout(resolve, 300));

    const hit = await scrape(request, cachedBody);
    const extra = await scrape(request, body('/static.html'));

    expect(hit.status()).toBe(200);
    expect(hit.headers()['x-cache']).toBe('HIT');
    expect(extra.status()).toBe(429);

    await Promise.all(busy);
  });
});
