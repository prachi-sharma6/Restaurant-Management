import { createApp } from './app.js';
import { loadConfig } from './config.js';

const { port } = loadConfig();

const server = createApp().listen(port, (error) => {
  if (error) {
    console.error(`Could not start the API on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`API ready at http://localhost:${port}`);
});

// Let requests in progress finish before the process stops.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
