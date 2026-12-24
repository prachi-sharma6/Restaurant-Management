import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { startDemoResets } from './demo/reset.js';
import { createLive } from './live/live.js';

const { port, databaseUrl, isProduction, isDemo, webRoot, trustProxy } = loadConfig();
const db = createDatabase(databaseUrl);
const live = createLive();
if (isDemo) await startDemoResets(db, live);
const app = createApp({
  db,
  secureCookies: isProduction,
  webRoot,
  trustProxy,
  isDemo,
  live,
});

const server = app.listen(port, (error) => {
  if (error) {
    console.error(`Could not start the API on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`API ready at http://localhost:${port}`);
});

// Let requests in progress finish before the process stops.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void db.$disconnect().finally(() => process.exit(0)));
    // Live pages stay connected for hours, so end them. They reconnect by themselves.
    setTimeout(() => server.closeAllConnections(), 2_000).unref();
  });
}
