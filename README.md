# Playwright Scraper API

**English** · [Русский](README.ru.md)

A REST API that opens dynamic web pages (including JavaScript-rendered SPAs) in a headless Chromium, extracts the data you describe, normalizes and validates it, and returns clean JSON.

It has two layers: a **universal scraping engine** (`POST /api/scrape`) that works on any page, and **presets** (`GET /api/books`) built on top of it.

```
GET /api/books?page=3

{
  "source": "books.toscrape.com",
  "page": 3,
  "cached": false,
  "scrapedAt": "2026-11-28T14:02:11.512Z",
  "scrapeTimeMs": 2173,
  "count": 20,
  "items": [
    { "title": "Slow States of Collapse: Poems", "price": { "amount": 57.31, "currency": "GBP" }, "inStock": true },
    ...
  ]
}
```

## Features

- **Works with SPAs.** It waits for the content to appear in the DOM instead of reading the initial HTML.
- **Declarative extraction.** You list a CSS selector per field and get typed values back (`string`, `number`, `price`, `boolean`).
- **Normalization.** `"£51.77"` becomes `{ amount: 51.77, currency: "GBP" }` and `"1.299,50 €"` becomes `1299.5`.
- **Result validation.** A Zod schema is built from your field spec. If the page layout changes, you get a `502` that names the item and field that broke, not silently missing data.
- **Resource control.** There is one shared browser, an isolated context per request that is always closed, a limit on concurrent pages with an immediate `429`, and blocked images, fonts and media.
- **Caching.** In-memory TTL + LRU cache with `X-Cache: HIT | MISS | BYPASS`. Identical concurrent requests share one scrape.
- **SSRF protection.** Private, loopback and cloud-metadata addresses are rejected, including through DNS and redirects.
- **OpenAPI docs.** Swagger UI at `/docs` is generated from the same Zod schemas that validate requests.
- **124 tests.** Integration tests run against a local fixture site and never touch the internet; unit tests cover the pure logic.

## Tech stack

Node.js · TypeScript (strict) · Fastify 5 · Playwright (Chromium) · Zod 4 · `@playwright/test` as the test runner

## Quick start

Requires Node.js 22+.

```bash
npm install
npx playwright install chromium
npm run dev
```

Then open:

- http://127.0.0.1:3000/docs to try every endpoint in Swagger UI
- http://127.0.0.1:3000/api/books?page=2 for the books preset
- http://127.0.0.1:3000/health for the health check

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Run from TypeScript sources with auto-reload |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled build |
| `npm test` | Run all tests (starts the API and the fixture site automatically) |
| `npm run test:ui` | Playwright UI mode: run tests one by one and inspect requests |
| `npm run typecheck` | Type-check sources and tests |

## API

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/scrape` | Universal engine: scrape any page with your own extraction spec |
| `GET` | `/api/books?page=1&fresh=false` | Preset for [books.toscrape.com](https://books.toscrape.com), pages 1–50 |
| `GET` | `/health` | `200` when the browser is ready, `503` otherwise |
| `GET` | `/docs` | Swagger UI (`/docs/json` for the raw OpenAPI document) |

### `POST /api/scrape`

```bash
curl -s http://127.0.0.1:3000/api/scrape \
  -H 'content-type: application/json' \
  -d '{
    "url": "https://books.toscrape.com/catalogue/page-1.html",
    "items": {
      "selector": "article.product_pod",
      "limit": 3,
      "fields": {
        "title":   { "selector": "h3 a", "attr": "title" },
        "price":   { "selector": ".price_color", "type": "price" },
        "inStock": { "selector": ".availability", "type": "boolean", "match": "In stock" }
      }
    }
  }'
```

| Field | Default | Meaning |
|---|---|---|
| `url` | — | Page to open (`http`/`https`, public address only) |
| `items.selector` | — | Each matching element becomes one item |
| `items.fields.<name>.selector` | item itself | CSS selector inside the item |
| `items.fields.<name>.attr` | text content | Read an attribute instead, e.g. `href` |
| `items.fields.<name>.type` | `string` | `string` · `number` · `price` · `boolean` |
| `items.fields.<name>.match` | — | `boolean` only: true if the text contains this substring |
| `items.fields.<name>.optional` | `false` | Allow `null` instead of failing with `502` |
| `items.limit` | `100` | Maximum number of items |
| `waitFor` | `items.selector` | Selector to wait for before extracting |
| `timeoutMs` | `15000` | Total budget for loading and waiting (1000–15000) |
| `fresh` | `false` | Skip the cache |

Response headers: `X-Cache` (`HIT` / `MISS` / `BYPASS`) and `Server-Timing` (server processing time).

### Errors

Every error has the same shape: `{ statusCode, error, message, details? }`, where `details` lists `{ path, message }` per problem.

| Code | When |
|---|---|
| `400` | Request does not match the schema, invalid CSS selector, or URL resolves to a non-public address |
| `429` | All browser slots are busy. Comes with a `Retry-After` header |
| `502` | Target unreachable, responded with an HTTP error, or extracted data does not match the requested fields (layout changed) |
| `503` | Browser is not available |
| `504` | Page did not load, or the awaited selector did not appear, within `timeoutMs` |

## How a request flows

```mermaid
flowchart LR
  A[Request] --> B{Zod schema}
  B -- invalid --> E400[400]
  B --> C{Cache}
  C -- hit --> R[200 + X-Cache: HIT]
  C -- miss --> D{Same request in flight?}
  D -- yes --> W[Wait for it]
  D -- no --> S{SSRF check}
  S -- private --> E400b[400]
  S --> L{Free browser slot?}
  L -- no --> E429[429 + Retry-After]
  L -- yes --> P[New isolated context:<br/>block media, navigate,<br/>wait for selector, extract]
  P --> N[Normalize + validate]
  N -- mismatch --> E502[502]
  N --> K[Store in cache] --> R2[200 + X-Cache: MISS]
```

## Configuration

All settings are environment variables, validated at startup. A bad value stops the process with a clear message.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Bind address (use `0.0.0.0` in containers) |
| `LOG_LEVEL` | `info` | `fatal` … `trace`, or `silent` |
| `CACHE_TTL_MS` | `60000` | Cache lifetime; `0` disables caching |
| `CACHE_MAX_ENTRIES` | `500` | Least recently used entries are evicted beyond this |
| `MAX_CONCURRENT_PAGES` | `2` | Browser pages open at the same time (1–10) |
| `RETRY_AFTER_SECONDS` | `5` | Value of `Retry-After` on `429` |
| `ALLOW_PRIVATE_NETWORKS` | `false` | Turns SSRF protection **off**. Only for tests and local development |
| `BOOKS_BASE_URL` | `https://books.toscrape.com` | Target of the books preset |

## Project structure

```
src/
  index.ts            entry point: wiring and graceful shutdown
  app.ts              Fastify app factory: routes, Swagger, error handler
  config.ts           environment settings (Zod)
  errors.ts           AppError hierarchy -> HTTP status codes
  error-handler.ts    one place that turns errors into responses
  routes/             /health, /api/scrape, /api/books
  schemas/            Zod schemas for requests and responses (also feed Swagger)
  services/           ScrapeService: cache -> dedup -> SSRF -> limiter -> scrape
  browser/            BrowserManager (shared Chromium) and request filter
  scraper/            navigate + wait + extract, normalization, result validation
  cache/              TTL + LRU cache and stable cache key
  concurrency/        non-queuing slot limiter
  security/           SSRF guard
  presets/            books preset
tests/
  *.spec.ts           integration tests over HTTP
  unit/               unit tests for pure logic
  fixtures/           local test site: static page, SPA, books copy, resource probe
  support/            fixture server, ports
docs/
  SPEC.md             formal requirements and how each one is verified
```

## Design decisions

**Engine and presets.** A preset is configuration, not code: it builds a regular scrape request and runs it through the same schema and pipeline. Adding a new site means writing a new preset file; the engine stays untouched. Presets and equivalent `/api/scrape` requests share the cache.

**One browser, one context per request.** Launching Chromium is expensive, so it is launched once. Each request gets its own `BrowserContext` (separate cookies and storage, like a private window), which is closed in `finally` whatever happens.

**Fail fast instead of queueing.** When all page slots are busy, the client immediately gets `429` with `Retry-After` and decides whether to retry. A queue could grow without bound and leave clients waiting without knowing for how long. Cache hits and requests joined to an in-flight scrape never take a slot.

**Fields are required by default.** If you asked for a price, a missing price is an error (`502`, with the item and field named). Making fields optional by default would hide layout changes behind silent `null`s.

**Cache keys ignore formatting.** The key is a hash of the request after defaults are applied, with sorted keys and a normalized URL, so equivalent requests hit the same entry. `fresh` and `timeoutMs` change how we scrape, not what we get, so they are excluded.

**SSRF protection in three layers.**
1. The target hostname is resolved and every address is checked before a browser slot is taken.
2. Every request the page makes is checked in `page.route`, so the page's own JavaScript cannot reach the internal network.
3. The final URL is checked after navigation, because Playwright does not route redirects.

## Measurements and limitations

- **Resource blocking.** On books.toscrape.com (median of 7 uncached runs) blocking images, fonts and media cut the time from **2362 ms to 2173 ms (about 8%)**. The gain is small because the engine waits for `DOMContentLoaded`, and images load after it anyway. Most of the time is connection setup (TLS) for each fresh, isolated context. Reusing one context would be faster but would break isolation between clients. The real benefit of blocking is less bandwidth, memory and CPU per page.
- **Cache timing.** A cache hit is served in about 1 ms of server time, which the tests verify through the `Server-Timing` header rather than client-side timing, which was flaky.
- **SSRF.** A redirect into a private network is detected after the browser has already requested it. The content is never returned, but the request happens. DNS rebinding between our check and the browser's lookup is theoretically possible. In production, combine this with network-level egress rules.
- **Number parsing.** `12,500` is read as `12500`; without knowing the site's locale it is ambiguous. A bare `$` is assumed to be USD.
- **Single process.** The cache and the limiter live in memory. Several instances would need a shared store such as Redis.
- **No automatic browser restart.** If Chromium crashes, `/health` reports `503` and the process should be restarted by its supervisor.

## Testing

```bash
npm test
```

Playwright starts three servers: the local fixture site, the API with private networks allowed (to reach the fixtures), and a second API instance with SSRF protection on. Tests run with a single worker so the concurrency tests do not interfere with each other.

- **Integration tests** call the API over HTTP: extraction from a static page and a JS-rendered SPA, typed values, `502`/`504` paths, caching, `429`, resource blocking, SSRF, the books preset and the docs.
- **Unit tests** check number and price parsing, the cache, cache keys, the limiter and IP range checks.
- Timing- and concurrency-sensitive tests were repeated 15–40 times in a row to rule out flakiness. Key tests were also checked by temporarily breaking the code and confirming that they fail.

## Specification

[docs/SPEC.md](docs/SPEC.md) lists the formal requirements and maps each one to the code and tests that cover it.

## Responsible use

Scraping is subject to each site's terms of service and robots.txt. The examples use [books.toscrape.com](https://books.toscrape.com), a sandbox built for scraping practice.
