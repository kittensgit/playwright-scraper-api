import { defineConfig } from '@playwright/test';
import {
  API_PORT,
  API_URL,
  FIXTURES_URL,
  GUARDED_API_PORT,
  GUARDED_API_URL,
} from './tests/support/ports.js';

const apiServer = (port: number, url: string, allowPrivateNetworks: boolean) => ({
  command: 'npx tsx src/index.ts',
  url: `${url}/health`,
  reuseExistingServer: !process.env.CI,
  timeout: 30_000,
  env: {
    PORT: String(port),
    HOST: '127.0.0.1',
    LOG_LEVEL: 'error',
    ALLOW_PRIVATE_NETWORKS: String(allowPrivateNetworks),
    BOOKS_BASE_URL: `${FIXTURES_URL}/books`,
  },
});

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
    apiServer(API_PORT, API_URL, true),
    apiServer(GUARDED_API_PORT, GUARDED_API_URL, false),
  ],
});
