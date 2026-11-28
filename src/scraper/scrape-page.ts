import { errors, type Page } from 'playwright';
import { installRequestFilter } from '../browser/request-filter.js';
import { BadGatewayError, BadRequestError, GatewayTimeoutError } from '../errors.js';
import type { ScrapeRequest } from '../schemas/scrape.schema.js';
import { isPublicHost } from '../security/network-guard.js';

export type RawItem = Record<string, string | null>;

export interface ScrapePageOptions {
  allowPrivateNetworks: boolean;
}

interface SelectorRef {
  path: string;
  selector: string;
}

export async function scrapePage(
  page: Page,
  request: ScrapeRequest,
  options: ScrapePageOptions,
): Promise<RawItem[]> {
  const deadline = Date.now() + request.timeoutMs;
  const remaining = () => Math.max(deadline - Date.now(), 1);

  await assertValidSelectors(page, collectSelectors(request));
  await installRequestFilter(page, options);
  await navigate(page, request.url, remaining());

  if (!options.allowPrivateNetworks) {
    await assertLandedOnPublicHost(page);
  }

  await waitForSelector(page, request.waitFor ?? request.items.selector, remaining());

  return extractItems(page, request.items);
}

async function assertLandedOnPublicHost(page: Page): Promise<void> {
  const { hostname } = new URL(page.url());
  const isPublic = await isPublicHost(hostname).catch(() => false);

  if (!isPublic) {
    throw new BadRequestError('Target page redirected to a private or reserved network address', [
      { path: 'url', message: `Redirect to "${hostname}" is not allowed` },
    ]);
  }
}

function collectSelectors(request: ScrapeRequest): SelectorRef[] {
  const refs: SelectorRef[] = [{ path: 'items.selector', selector: request.items.selector }];

  if (request.waitFor) {
    refs.push({ path: 'waitFor', selector: request.waitFor });
  }

  for (const [name, field] of Object.entries(request.items.fields)) {
    if (field.selector) {
      refs.push({ path: `items.fields.${name}.selector`, selector: field.selector });
    }
  }

  return refs;
}

async function assertValidSelectors(page: Page, refs: SelectorRef[]): Promise<void> {
  const invalidIndexes = await page.evaluate(
    (selectors) =>
      selectors.flatMap((selector, index) => {
        try {
          document.createDocumentFragment().querySelector(selector);
          return [];
        } catch {
          return [index];
        }
      }),
    refs.map((ref) => ref.selector),
  );

  if (invalidIndexes.length > 0) {
    throw new BadRequestError(
      'Invalid CSS selector',
      invalidIndexes.map((index) => ({
        path: refs[index]?.path ?? 'unknown',
        message: `"${refs[index]?.selector}" is not a valid CSS selector`,
      })),
    );
  }
}

async function navigate(page: Page, url: string, timeout: number): Promise<void> {
  let response;
  try {
    response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
  } catch (error) {
    if (error instanceof errors.TimeoutError) {
      throw new GatewayTimeoutError(`Target page did not load within ${timeout} ms`);
    }
    throw new BadGatewayError('Target page could not be loaded', [
      { path: 'url', message: firstLine(error) },
    ]);
  }

  if (response && !response.ok()) {
    throw new BadGatewayError(`Target page responded with HTTP ${response.status()}`);
  }
}

async function waitForSelector(page: Page, selector: string, timeout: number): Promise<void> {
  try {
    await page.locator(`css=${selector}`).first().waitFor({ state: 'attached', timeout });
  } catch (error) {
    if (error instanceof errors.TimeoutError) {
      throw new GatewayTimeoutError(`Selector "${selector}" did not appear within ${timeout} ms`);
    }
    throw error;
  }
}

async function extractItems(page: Page, items: ScrapeRequest['items']): Promise<RawItem[]> {
  return page.locator(`css=${items.selector}`).evaluateAll(
    (elements, { fields, limit }) =>
      elements.slice(0, limit).map((element) => {
        const item: Record<string, string | null> = {};

        for (const [name, field] of Object.entries(fields)) {
          const target = field.selector ? element.querySelector(field.selector) : element;
          const raw = target ? (field.attr ? target.getAttribute(field.attr) : target.textContent) : null;
          item[name] = raw === null ? null : raw.replace(/\s+/g, ' ').trim();
        }

        return item;
      }),
    { fields: items.fields, limit: items.limit },
  );
}

function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n')[0] ?? message;
}
