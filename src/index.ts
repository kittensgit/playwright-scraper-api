import { buildApp } from './app.js';
import { BrowserManager } from './browser/browser-manager.js';
import { loadConfig } from './config.js';

const config = loadConfig();

// 1. Start the browser BEFORE accepting traffic: the very first request
//    should already find a ready browser.
const browser = new BrowserManager();
await browser.start();

// 2. Build the HTTP app and start listening.
const app = buildApp({ browser }, config);

try {
  await app.listen({ port: config.PORT, host: config.HOST });
} catch (err) {
  app.log.error(err, 'failed to start server');
  await browser.stop();
  process.exit(1);
}

// 3. Graceful shutdown.
//    Order matters: first stop accepting new requests and let in-flight
//    ones finish (app.close), only then kill the browser they depend on.
let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return; // second Ctrl+C while closing — ignore
  shuttingDown = true;
  app.log.info({ signal }, 'shutting down');

  try {
    await app.close();
    await browser.stop();
    process.exit(0);
  } catch (err) {
    app.log.error(err, 'error during shutdown');
    process.exit(1);
  }
}

process.on('SIGINT', (signal) => void shutdown(signal));
process.on('SIGTERM', (signal) => void shutdown(signal));
