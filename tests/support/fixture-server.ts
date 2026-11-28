import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { FIXTURES_PORT } from './ports.js';

const root = resolve(import.meta.dirname, '..', 'fixtures');

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const DELAYED_PREFIX = '/delayed';
const MAX_DELAY_MS = 10_000;

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let { pathname } = url;

  if (pathname.startsWith(`${DELAYED_PREFIX}/`)) {
    const delayMs = Math.min(Number(url.searchParams.get('ms') ?? 1_000), MAX_DELAY_MS);
    await sleep(delayMs);
    pathname = pathname.slice(DELAYED_PREFIX.length);
  }

  const filePath = resolve(root, `.${pathname}`);
  if (!filePath.startsWith(root + sep)) {
    res.writeHead(403).end();
    return;
  }

  try {
    const body = await readFile(filePath);
    res.writeHead(200, { 'content-type': contentTypes[extname(filePath)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
});

server.listen(FIXTURES_PORT, '127.0.0.1');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
