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
