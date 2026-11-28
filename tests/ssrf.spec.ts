import { expect, test } from '@playwright/test';
import { FIXTURES_URL, GUARDED_API_URL } from './support/ports.js';

const forbiddenUrls = [
  `${FIXTURES_URL}/static.html`,
  'http://localhost/',
  'http://[::1]/',
  'http://[::ffff:127.0.0.1]/',
  'http://2130706433/',
  'http://0.0.0.0/',
  'http://10.0.0.1/',
  'http://192.168.1.1/',
  'http://169.254.169.254/latest/meta-data/',
];

test.describe('SSRF protection (ALLOW_PRIVATE_NETWORKS=false)', () => {
  for (const url of forbiddenUrls) {
    test(`refuses ${url}`, async ({ request }) => {
      const response = await request.post(`${GUARDED_API_URL}/api/scrape`, {
        data: { url, items: { selector: 'body', fields: { text: {} } } },
      });

      expect(response.status()).toBe(400);
      expect(await response.json()).toMatchObject({
        statusCode: 400,
        message: 'URL points to a private or reserved network address',
        details: [{ path: 'url' }],
      });
    });
  }
});
