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
};

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');

  if (pathname === '/slow') {
    await sleep(5_000);
    res.writeHead(200, { 'content-type': contentTypes['.html'] });
    res.end('<!doctype html><title>slow</title>');
    return;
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
