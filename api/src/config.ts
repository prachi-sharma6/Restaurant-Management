import { existsSync } from 'node:fs';
import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: port.optional(),
    PORT: port.optional(),
    /** The built web app. Set it to serve the pages and the API from one address. */
    WEB_ROOT: z.string().min(1).optional(),
    /** How many proxies stand in front, so sign-in limits see real visitor addresses. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Runs a public demo: one-click sign-in, and all data is reset every hour. */
    DEMO_MODE: z.stringbool().default(false),
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'Needs a PostgreSQL address. For local development, run: npm run db:setup',
    }),
  })
  .transform((env) => ({
    isProduction: env.NODE_ENV === 'production',
    // Hosting services set PORT. In development it may belong to the web app, so ignore it.
    port: env.API_PORT ?? (env.NODE_ENV === 'production' ? env.PORT : undefined) ?? 4000,
    databaseUrl: env.DATABASE_URL,
    webRoot: env.WEB_ROOT,
    trustProxy: env.TRUST_PROXY,
    isDemo: env.DEMO_MODE,
    demoPasswords: env.DEMO_MODE || env.NODE_ENV !== 'production',
  }));

export function readConfig(env: NodeJS.ProcessEnv) {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    // Stop at startup with a readable reason instead of failing later on a request.
    throw new Error(`Invalid environment settings:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export function loadConfig() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  return readConfig(process.env);
}
