import type { Page, Route } from 'playwright';

export const BLOCKED_RESOURCE_TYPES: ReadonlySet<string> = new Set(['image', 'font', 'media']);

export async function installRequestFilter(page: Page): Promise<void> {
  await page.route('**/*', (route: Route) => {
    if (BLOCKED_RESOURCE_TYPES.has(route.request().resourceType())) {
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
}
