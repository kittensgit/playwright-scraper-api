import { expect, test } from '@playwright/test';

test.describe('API documentation', () => {
  test('serves an OpenAPI document describing every endpoint', async ({ request }) => {
    const response = await request.get('/docs/json');

    expect(response.status()).toBe(200);
    const spec = await response.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining(['/health', '/api/scrape', '/api/books']),
    );
    expect(Object.keys(spec.paths['/api/scrape'].post.responses)).toEqual(
      expect.arrayContaining(['200', '400', '429', '502', '503', '504']),
    );
  });

  test('serves the Swagger UI page', async ({ request }) => {
    const response = await request.get('/docs');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/html');
  });
});
