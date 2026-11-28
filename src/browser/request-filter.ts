import type { Page, Route } from 'playwright';
import { isPublicHost } from '../security/network-guard.js';

export const BLOCKED_RESOURCE_TYPES: ReadonlySet<string> = new Set(['image', 'font', 'media']);

export interface RequestFilterOptions {
  allowPrivateNetworks: boolean;
}

export async function installRequestFilter(page: Page, options: RequestFilterOptions): Promise<void> {
  const hostVerdicts = new Map<string, Promise<boolean>>();

  const isAllowedHost = (hostname: string): Promise<boolean> => {
    let verdict = hostVerdicts.get(hostname);
    if (!verdict) {
      verdict = isPublicHost(hostname).catch(() => false);
      hostVerdicts.set(hostname, verdict);
    }
    return verdict;
  };

  await page.route('**/*', async (route: Route) => {
    const request = route.request();

    if (BLOCKED_RESOURCE_TYPES.has(request.resourceType())) {
      return route.abort('blockedbyclient');
    }

    if (!options.allowPrivateNetworks) {
      const { protocol, hostname } = new URL(request.url());
      const isHttp = protocol === 'http:' || protocol === 'https:';
      if (isHttp && !(await isAllowedHost(hostname))) {
        return route.abort('blockedbyclient');
      }
    }

    return route.continue();
  });
}
