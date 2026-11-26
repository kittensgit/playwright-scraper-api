import { defineConfig } from '@playwright/test';

// A dedicated port so tests never collide with a dev server on :3000.
const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',

  use: {
    baseURL: BASE_URL,
  },

  // Playwright starts our API before the tests and stops it afterwards.
  // It waits until /health answers, so tests never hit a half-started server.
  webServer: {
    command: 'npx tsx src/index.ts',
    url: `${BASE_URL}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    env: {
      PORT: String(PORT),
      HOST: '127.0.0.1',
      LOG_LEVEL: 'warn',
    },
  },
});
