import { chromium, type Browser, type Page } from 'playwright';
import { ServiceUnavailableError } from '../errors.js';

export class BrowserManager {
  private browser: Browser | null = null;

  async start(): Promise<void> {
    if (this.browser) return;
    this.browser = await chromium.launch({ headless: true });
  }

  isReady(): boolean {
    return this.browser?.isConnected() ?? false;
  }

  async withPage<T>(task: (page: Page) => Promise<T>): Promise<T> {
    if (!this.browser?.isConnected()) {
      throw new ServiceUnavailableError('Browser is not available');
    }

    const context = await this.browser.newContext();
    try {
      const page = await context.newPage();
      return await task(page);
    } finally {
      await context.close();
    }
  }

  async stop(): Promise<void> {
    const browser = this.browser;
    this.browser = null;
    await browser?.close();
  }
}
