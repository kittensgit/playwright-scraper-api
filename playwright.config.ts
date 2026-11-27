import { defineConfig } from '@playwright/test';
import { API_PORT, API_URL, FIXTURES_URL } from './tests/support/ports.js';

export default defineConfig({
  testDir: './tests',
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',

  use: {
    baseURL: API_URL,
  },

  webServer: [
    {
      command: 'npx tsx tests/support/fixture-server.ts',
      url: `${FIXTURES_URL}/static.html`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'npx tsx src/index.ts',
      url: `${API_URL}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        PORT: String(API_PORT),
        HOST: '127.0.0.1',
        LOG_LEVEL: 'warn',
      },
    },
  ],
});
