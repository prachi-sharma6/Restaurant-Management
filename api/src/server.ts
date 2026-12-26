import { createAssistant } from './assistant/assistant.js';
import { createClaude } from './assistant/claude.js';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { createBrevo, createMailer } from './email/mailer.js';
import { createRazorpay } from './payments/razorpay.js';
import { startDemoResets } from './demo/reset.js';
import { createLive } from './live/live.js';

/** Each question costs a little money, and anyone can open the public demo. */
const AI_QUESTIONS_PER_DAY = 100;

/** Anyone can type any address into the public demo. */
const EMAILS_PER_DAY = 100;

const config = loadConfig();
const { razorpay, brevo } = config;
const { port, databaseUrl, isProduction, isDemo, webRoot, trustProxy } = config;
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
  assistant: createAssistant({
    ask: config.anthropicKey ? createClaude(config.anthropicKey) : undefined,
    perDay: AI_QUESTIONS_PER_DAY,
  }),
  paymentProvider: razorpay && createRazorpay(razorpay.keyId, razorpay.keySecret),
  mailer: createMailer({
    send: brevo && createBrevo(brevo.apiKey, brevo.from),
    perDay: EMAILS_PER_DAY,
  }),
  publicUrl: config.publicUrl ?? `http://localhost:${port}`,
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
