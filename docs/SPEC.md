# Specification: Playwright Scraper API

**English** · [Русский](SPEC.ru.md)

| | |
|---|---|
| Version | 1.0 (matches release 0.1.0) |
| Status | Implemented |
| Related | [README](../README.md), OpenAPI document at `/docs/json` |

Requirements use **must** for mandatory behaviour and **should** for recommended behaviour.

## 1. Purpose and scope

The service is an HTTP API that opens dynamic web pages, including single-page applications rendered by client-side JavaScript, in a headless browser. It extracts data described by the client, converts and validates it, and returns structured JSON.

The project demonstrates:

- backend engineering: Fastify, TypeScript, request and result validation, caching, resource control, security;
- browser automation with Playwright: browser contexts, waiting for elements, locators, request interception;
- API integration testing with `@playwright/test`.

## 2. Definitions

| Term | Meaning |
|---|---|
| Engine | The universal scraping pipeline behind `POST /api/scrape` |
| Preset | An endpoint that builds an engine request from fixed configuration (e.g. `GET /api/books`) |
| Item | One element of the page matching `items.selector`; becomes one object in the response |
| Field | A named value extracted from an item, described by a field spec |
| Slot | Permission to keep one browser page open; limited by `MAX_CONCURRENT_PAGES` |
| Non-public address | Loopback, private, link-local, CGNAT, multicast or reserved IPv4/IPv6 address |

## 3. Technology stack

| Area | Technology |
|---|---|
| Runtime and language | Node.js ≥ 22, TypeScript in strict mode, ES modules |
| Web framework | Fastify 5 |
| Browser automation | Playwright, Chromium |
| Validation | Zod 4, integrated through `fastify-type-provider-zod` |
| API documentation | `@fastify/swagger`, `@fastify/swagger-ui` (OpenAPI 3.1) |
| Testing | `@playwright/test` (integration and unit tests) |

## 4. Functional requirements

### FR-1. Health check — `GET /health`

- **FR-1.1** The endpoint must return `{ status, browserReady, uptimeSeconds }`.
- **FR-1.2** When the browser is connected it must respond `200` with `status: "ok"`, `browserReady: true`.
- **FR-1.3** When the browser is not connected it must respond `503` with `status: "degraded"`, `browserReady: false`, so that an orchestrator can stop routing traffic to the instance.

### FR-2. Universal scraping — `POST /api/scrape`

**FR-2.1 Request contract.** The body must match this schema; any violation results in `400`.

| Field | Type | Rules | Default |
|---|---|---|---|
| `url` | string | Valid URL, protocol `http` or `https` | required |
| `items.selector` | string | CSS selector, 1–500 chars | required |
| `items.fields` | object | 1–20 entries; names match `^[A-Za-z_][A-Za-z0-9_]{0,63}$` | required |
| `items.fields.*.selector` | string | CSS selector relative to the item | the item itself |
| `items.fields.*.attr` | string | Attribute to read | text content |
| `items.fields.*.type` | enum | `string`, `number`, `price`, `boolean` | `string` |
| `items.fields.*.match` | string | Allowed only when `type` is `boolean` | — |
| `items.fields.*.optional` | boolean | | `false` |
| `items.limit` | integer | 1–100 | 100 |
| `waitFor` | string | CSS selector | `items.selector` |
| `timeoutMs` | integer | 1000–15000 | 15000 |
| `fresh` | boolean | | `false` |

- **FR-2.1.1** Unknown keys at any level must be rejected, so that typos are reported rather than ignored.
- **FR-2.1.2** Every validation problem must be reported at once in `details`, each with a dot-separated `path` and a `message`.
- **FR-2.1.3** Syntactically invalid CSS selectors must be rejected with `400`, naming the offending field path.
- **FR-2.1.4** The request body must not exceed 64 KB.

**FR-2.2 Page processing.**

- **FR-2.2.1** The page must be opened in a new, isolated browser context.
- **FR-2.2.2** Navigation must wait for `DOMContentLoaded`, then wait until at least one element matching `waitFor` (or `items.selector`) is attached to the DOM. This supports content rendered by JavaScript after load.
- **FR-2.2.3** `timeoutMs` must be a single budget shared by navigation and waiting, not a per-step limit.

**FR-2.3 Extraction.**

- **FR-2.3.1** Each element matching `items.selector`, up to `items.limit`, must produce one item.
- **FR-2.3.2** For each field, the value must be the attribute `attr` or the text content of the first element matching `selector` inside the item. If `selector` is omitted, the item element itself is used.
- **FR-2.3.3** Text must be whitespace-collapsed and trimmed.
- **FR-2.3.4** Extraction should be performed in a single round trip to the browser.

**FR-2.4 Value conversion.**

| Type | Rule | Example |
|---|---|---|
| `string` | Text as is; empty text becomes `null` | `"Alpha Book"` |
| `number` | First number in the text. When both `.` and `,` appear, the last one is the decimal separator. A single `,` followed by exactly three digits is a thousands separator. Spaces and `'` are ignored | `"1.299,50"` → `1299.5` |
| `price` | `{ amount, currency }`; `amount` as for `number`; `currency` is an ISO 4217 code found in the text, otherwise derived from a symbol (`£ € ¥ ₽ ₴ ₹ ₩ ₺ ₪ zł $`), otherwise `null` | `"£51.77"` → `{ "amount": 51.77, "currency": "GBP" }` |
| `boolean` | Without `match`: whether the element exists. With `match`: whether the text contains `match`, case-insensitive | `"In stock"` → `true` |

**FR-2.5 Result validation.**

- **FR-2.5.1** A Zod schema must be built from the field specs and applied to every item.
- **FR-2.5.2** A field that is not `optional` must have a non-null value of its type. Otherwise the request must fail with `502`, and `details` must list the problems as `items.<index>.<field>` with the raw page value (`not found`, `empty`, or `could not parse "<raw>" as <type>`). At most 20 problems are listed.
- **FR-2.5.3** An `optional` field may be `null`.

**FR-2.6 Response.**

- **FR-2.6.1** A successful response must be `200` with `{ source, url, cached, scrapedAt, scrapeTimeMs, count, items }`, where `source` is the hostname, `scrapedAt` is the ISO 8601 time the data was scraped, and `scrapeTimeMs` is the duration of that scrape.
- **FR-2.6.2** The response must carry `X-Cache` (see NFR-3) and `Server-Timing` (see NFR-9) headers.

### FR-3. Books preset — `GET /api/books`

- **FR-3.1** Query parameters: `page` (integer 1–50, default 1) and `fresh` (`true`/`false`, also `1`/`0`, `yes`/`no`; default `false`). Any other value or unknown parameter must result in `400`.
- **FR-3.2** The preset must build an engine request for `<BOOKS_BASE_URL>/catalogue/page-<page>.html` with item selector `article.product_pod` and fields `title` (attribute `title` of `h3 a`), `price` (`.price_color`, type `price`) and `inStock` (`.availability`, type `boolean`, match `In stock`).
- **FR-3.3** The request must go through the same schema and pipeline as `POST /api/scrape`, so caching, limits, security and validation apply equally, and the cache is shared with equivalent engine requests.
- **FR-3.4** The response must be the engine response plus `page`.
- **FR-3.5** A page that does not exist on the target site must result in `502`.

### FR-4. API documentation

- **FR-4.1** An OpenAPI 3.1 document must be served at `/docs/json`, generated from the same Zod schemas that validate requests.
- **FR-4.2** Swagger UI must be served at `/docs`, with descriptions of fields, an example request for `POST /api/scrape` and the documented error responses.

## 5. Non-functional requirements

### NFR-1. Browser lifecycle

- **NFR-1.1** A single shared Chromium instance must be launched before the server starts accepting requests.
- **NFR-1.2** Each scrape must use its own `BrowserContext`, which must be closed in a `finally` block regardless of the outcome.
- **NFR-1.3** On `SIGINT` or `SIGTERM` the service must first stop accepting requests and let in-flight requests finish, then close the browser and exit. A repeated signal during shutdown must be ignored.

### NFR-2. Concurrency control

- **NFR-2.1** No more than `MAX_CONCURRENT_PAGES` (default 2) pages may be open at the same time.
- **NFR-2.2** A request that needs a page while all slots are busy must be rejected immediately with `429` and a `Retry-After` header (`RETRY_AFTER_SECONDS`, default 5). Requests must not be queued.
- **NFR-2.3** A slot must be taken only when a page is actually opened: cache hits and requests joined to an identical in-flight scrape must not consume slots.
- **NFR-2.4** A slot must be released after the browser context is closed, including when scraping fails.

### NFR-3. Caching

- **NFR-3.1** Successful results must be cached in memory for `CACHE_TTL_MS` (default 60 s). Errors must not be cached.
- **NFR-3.2** The cache must hold at most `CACHE_MAX_ENTRIES` (default 500) entries, evicting the least recently used.
- **NFR-3.3** The cache key must be a hash of the request after defaults are applied, independent of key order and URL letter case. `fresh` and `timeoutMs` must not affect the key.
- **NFR-3.4** A cached response must be returned without opening a browser page, with `cached: true`, the original `scrapedAt`, and `X-Cache: HIT`. It must be served in under 20 ms of server time.
- **NFR-3.5** `fresh: true` must skip the cache read, scrape again, update the cache, and return `X-Cache: BYPASS`. Otherwise a scrape returns `X-Cache: MISS`.
- **NFR-3.6** Identical requests arriving while a scrape for the same key is in progress must wait for and share that scrape's result.

### NFR-4. Timeouts

- **NFR-4.1** Loading the target page and waiting for its content must not exceed `timeoutMs`, at most 15 000 ms.

### NFR-5. Error handling

- **NFR-5.1** Every error response must have the shape `{ statusCode, error, message, details? }`.

| Code | Condition |
|---|---|
| `400` | Request does not match the schema; malformed JSON; invalid CSS selector; target URL or redirect resolves to a non-public address |
| `429` | No free browser slot (with `Retry-After`) |
| `502` | Target unreachable or DNS failure; target responded with HTTP status ≥ 400; extracted data does not match the requested fields |
| `503` | Browser not available |
| `504` | Page did not load, or the awaited selector did not appear, within `timeoutMs` |
| `500` | Unexpected internal error: details must be logged and must not be exposed to the client |

### NFR-6. Resource usage

- **NFR-6.1** Requests for images, fonts and media must be aborted with `page.route()`. Scripts and stylesheets must still load.

### NFR-7. Security

- **NFR-7.1** Unless `ALLOW_PRIVATE_NETWORKS=true`, the service must refuse to scrape non-public addresses: loopback, RFC 1918 private ranges, link-local (including cloud metadata `169.254.169.254`), CGNAT, `0.0.0.0/8`, multicast, reserved, and their IPv6 counterparts, including IPv4-mapped IPv6.
- **NFR-7.2** The check must apply to the resolved IP addresses, not the hostname. A hostname is rejected if any of its addresses is non-public.
- **NFR-7.3** The check must be applied (a) to the target URL before a browser slot is taken, (b) to every request issued by the page, and (c) to the final URL after navigation, since redirects bypass request interception.
- **NFR-7.4** When protection is disabled, a warning must be logged at startup.

### NFR-8. Configuration

- **NFR-8.1** All settings must come from environment variables and be validated at startup. An invalid value must stop the process with a readable message.
- **NFR-8.2** Boolean variables must be parsed strictly, so that `"false"` is false.

| Variable | Default |
|---|---|
| `PORT` | `3000` |
| `HOST` | `127.0.0.1` |
| `LOG_LEVEL` | `info` |
| `CACHE_TTL_MS` | `60000` |
| `CACHE_MAX_ENTRIES` | `500` |
| `MAX_CONCURRENT_PAGES` | `2` |
| `RETRY_AFTER_SECONDS` | `5` |
| `ALLOW_PRIVATE_NETWORKS` | `false` |
| `BOOKS_BASE_URL` | `https://books.toscrape.com` |

### NFR-9. Observability

- **NFR-9.1** The service must write structured JSON logs. Server-side failures (`5xx`) must be logged with their cause.
- **NFR-9.2** Every response must carry `Server-Timing: app;dur=<ms>` with the server processing time.

## 6. Verification

Tests must not depend on the internet. Integration tests run against a local fixture site that serves a static page, a page rendered by JavaScript after a delay, copies of two books.toscrape.com catalogue pages, a resource probe page, and a configurable delay endpoint. A second API instance runs with SSRF protection enabled.

| Requirement | Verified by |
|---|---|
| FR-1 | `tests/health.spec.ts` |
| FR-2.1 | `tests/scrape-validation.spec.ts`, `tests/unit/cache-key.spec.ts` |
| FR-2.2, FR-2.3 | `tests/scrape.spec.ts` (extraction, SPA) |
| FR-2.4 | `tests/unit/normalize.spec.ts`, `tests/scrape.spec.ts` (typed values) |
| FR-2.5 | `tests/scrape.spec.ts` (result validation) |
| FR-3 | `tests/books.spec.ts` |
| FR-4 | `tests/docs.spec.ts` |
| NFR-2 | `tests/concurrency.spec.ts`, `tests/unit/concurrency-limiter.spec.ts` |
| NFR-3 | `tests/cache.spec.ts`, `tests/unit/ttl-cache.spec.ts`, `tests/unit/cache-key.spec.ts` |
| NFR-4, NFR-5 | `tests/scrape.spec.ts` (upstream errors), `tests/scrape-validation.spec.ts` |
| NFR-6 | `tests/scrape.spec.ts` (resource blocking) |
| NFR-7 | `tests/ssrf.spec.ts`, `tests/unit/network-guard.spec.ts` |
| NFR-1, NFR-8, NFR-9 | Code review and manual checks; `Server-Timing` is used by `tests/cache.spec.ts` |

## 7. Out of scope

- Shared cache or rate limiting across several instances (would require e.g. Redis).
- Automatic browser restart after a crash (left to the process supervisor).
- Authentication and per-client quotas.
- Compliance checks against robots.txt or site terms of service.
- Network-level egress filtering; the in-app SSRF guard is a second line of defence.

## Appendix A. Changes from the initial draft

| Initial draft | This specification | Reason |
|---|---|---|
| One themed endpoint for one site | Universal engine plus presets | Works with any site; adding a site does not require code changes in the engine |
| `price` and `currency` as separate fields | `price: { amount, currency }` | One requested field maps to one response field |
| `/health` always `200` | `503` when the browser is down | Lets orchestrators detect a broken instance |
| Plain `Map` cache | `Map` with TTL and LRU limit, request de-duplication | Unbounded key space of the universal API |
| `X-Cache: HIT` | `HIT`, `MISS`, `BYPASS`, plus `scrapedAt` | Clients can see where data came from and how fresh it is |
| Cache hit faster than 20 ms (measured by client) | Measured by server via `Server-Timing` | Client-side timing was flaky |
| 2–3× speed-up from resource blocking | Measured ~8% on books.toscrape.com | Images load after `DOMContentLoaded`, which the engine waits for; connection setup dominates |
| — | SSRF protection | Required once clients can supply arbitrary URLs |
| — | OpenAPI documentation | Self-describing API for reviewers and clients |
