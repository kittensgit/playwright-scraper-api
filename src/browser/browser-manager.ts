import { chromium, type Browser } from 'playwright';

/**
 * Owns the single shared Chromium instance.
 *
 * Launching a browser is expensive (hundreds of ms, tens of MB of RAM),
 * so we do it once at startup and reuse it. Each request will later get
 * its own lightweight, isolated BrowserContext on top of this instance.
 */
export class BrowserManager {
  private browser: Browser | null = null;

  async start(): Promise<void> {
    if (this.browser) return;
    this.browser = await chromium.launch({ headless: true });
  }

  /** True when Chromium is running and the connection to it is alive. */
  isReady(): boolean {
    return this.browser?.isConnected() ?? false;
  }

  async stop(): Promise<void> {
    const browser = this.browser;
    this.browser = null;
    await browser?.close();
  }
}
